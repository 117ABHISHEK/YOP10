import {
  type Machine,
  type InsertMachine,
  type MaintenanceLog,
  type InsertMaintenanceLog,
  MachineStatus,
  type User,
  type InsertUser,
} from "@shared/schema";
import { randomUUID } from "crypto";
import { calculateMachineStatus, calculateNextMaintenance } from "../client/src/services/status";
import { MongoClient, ObjectId, type Document } from "mongodb";

export interface IStorage {
  // User methods
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;

  // Machine methods
  getMachines(userId: string): Promise<Machine[]>;
  getMachine(userId: string, id: string): Promise<Machine | undefined>;
  createMachine(userId: string, machine: InsertMachine): Promise<Machine>;
  updateMachine(userId: string, id: string, machine: InsertMachine): Promise<Machine>;
  deleteMachine(userId: string, id: string): Promise<void>;
  
  // Maintenance methods
  getMaintenanceLogs(userId: string, machineId?: string): Promise<MaintenanceLog[]>;
  createMaintenanceLog(userId: string, log: InsertMaintenanceLog): Promise<MaintenanceLog>;
  
  updateMachineStatus(userId: string, machineId: string): Promise<void>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private machines: Map<string, Machine>;
  private maintenanceLogs: Map<string, MaintenanceLog>;

  constructor() {
    this.users = new Map();
    this.machines = new Map();
    this.maintenanceLogs = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(u => u.username === username);
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getMachines(userId: string): Promise<Machine[]> {
    return Array.from(this.machines.values()).filter(m => m.userId === userId);
  }

  async getMachine(userId: string, id: string): Promise<Machine | undefined> {
    const machine = this.machines.get(id);
    if (machine && machine.userId === userId) return machine;
    return undefined;
  }

  async createMachine(userId: string, insertMachine: InsertMachine): Promise<Machine> {
    const id = randomUUID();
    
    let nextMaintenance: string | null = null;
    let status: string = MachineStatus.OK;
    
    if (insertMachine.lastMaintenance) {
      nextMaintenance = calculateNextMaintenance(
        insertMachine.lastMaintenance,
        insertMachine.maintenanceIntervalDays
      );
      status = calculateMachineStatus(nextMaintenance);
    }
    
    const machine: Machine = {
      id,
      name: insertMachine.name,
      type: insertMachine.type,
      lastMaintenance: insertMachine.lastMaintenance || null,
      nextMaintenance,
      status,
      maintenanceIntervalDays: insertMachine.maintenanceIntervalDays || 30,
      userId,
    };
    
    this.machines.set(id, machine);
    return machine;
  }

  async updateMachine(userId: string, id: string, updateData: InsertMachine): Promise<Machine> {
    const existing = this.machines.get(id);
    if (!existing || existing.userId !== userId) {
      throw new Error("Machine not found");
    }

    let nextMaintenance: string | null = null;
    let status: string = MachineStatus.OK;
    
    if (updateData.lastMaintenance) {
      nextMaintenance = calculateNextMaintenance(
        updateData.lastMaintenance,
        updateData.maintenanceIntervalDays || existing.maintenanceIntervalDays
      );
      status = calculateMachineStatus(nextMaintenance);
    }

    const machine: Machine = {
      id,
      name: updateData.name,
      type: updateData.type,
      lastMaintenance: updateData.lastMaintenance || null,
      nextMaintenance,
      status,
      maintenanceIntervalDays: updateData.maintenanceIntervalDays || existing.maintenanceIntervalDays,
      userId,
    };

    this.machines.set(id, machine);
    return machine;
  }

  async deleteMachine(userId: string, id: string): Promise<void> {
    const existing = this.machines.get(id);
    if (existing && existing.userId === userId) {
      this.machines.delete(id);
      Array.from(this.maintenanceLogs.entries())
        .filter(([_, log]) => log.machineId === id)
        .forEach(([logId]) => this.maintenanceLogs.delete(logId));
    }
  }

  async getMaintenanceLogs(userId: string, machineId?: string): Promise<MaintenanceLog[]> {
    const machineLogs = Array.from(this.maintenanceLogs.values());
    
    // First verify machine belongs to user if machineId provided
    if (machineId) {
      const machine = this.machines.get(machineId);
      if (!machine || machine.userId !== userId) return [];
      return machineLogs.filter(log => log.machineId === machineId);
    }

    // Otherwise return logs for all user's machines
    const userMachines = await this.getMachines(userId);
    const userMachineIds = new Set(userMachines.map(m => m.id));
    return machineLogs.filter(log => userMachineIds.has(log.machineId));
  }

  async createMaintenanceLog(userId: string, insertLog: InsertMaintenanceLog): Promise<MaintenanceLog> {
    const machine = this.machines.get(insertLog.machineId);
    if (!machine || machine.userId !== userId) {
      throw new Error("Machine not found");
    }

    const id = randomUUID();
    const log: MaintenanceLog = {
      ...insertLog,
      id,
    };
    
    this.maintenanceLogs.set(id, log);
    
    const nextMaintenance = calculateNextMaintenance(insertLog.date, machine.maintenanceIntervalDays);
    const status = calculateMachineStatus(nextMaintenance);
    
    const updatedMachine: Machine = {
      ...machine,
      lastMaintenance: insertLog.date,
      nextMaintenance,
      status,
    };
    
    this.machines.set(insertLog.machineId, updatedMachine);
    
    return log;
  }

  async updateMachineStatus(userId: string, machineId: string): Promise<void> {
    const machine = this.machines.get(machineId);
    if (machine && machine.userId === userId && machine.nextMaintenance) {
      const status = calculateMachineStatus(machine.nextMaintenance);
      this.machines.set(machineId, { ...machine, status });
    }
  }
}

export class MongoStorage implements IStorage {
  private client: MongoClient;
  private dbName: string;

  constructor(client: MongoClient, dbName = "factorytrack") {
    this.client = client;
    this.dbName = dbName;
  }

  private collection<T extends Document>(name: string) {
    return this.client.db(this.dbName).collection<T>(name);
  }

  async getUser(id: string): Promise<User | undefined> {
    const it = await this.collection<User>("users").findOne({ _id: new ObjectId(id) });
    if (!it) return undefined;
    return { ...it, id: it._id.toString() } as unknown as User;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const it = await this.collection<User>("users").findOne({ username });
    if (!it) return undefined;
    return { ...it, id: it._id.toString() } as unknown as User;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const res = await this.collection("users").insertOne(insertUser);
    return { ...insertUser, id: res.insertedId.toString() } as unknown as User;
  }

  async getMachines(userId: string): Promise<Machine[]> {
    const items = await this.collection<Machine>("machines").find({ userId }).toArray();
    return items.map((it: any) => ({ ...it, id: it._id.toString() }));
  }

  async getMachine(userId: string, id: string): Promise<Machine | undefined> {
    const objId = new ObjectId(id);
    const it = await this.collection<Machine>("machines").findOne({ _id: objId, userId });
    if (!it) return undefined;
    return { ...it, id: it._id.toString() } as unknown as Machine;
  }

  async createMachine(userId: string, insertMachine: InsertMachine): Promise<Machine> {
    const nowNext = insertMachine.lastMaintenance
      ? calculateNextMaintenance(insertMachine.lastMaintenance, insertMachine.maintenanceIntervalDays)
      : null;
    const status = nowNext ? calculateMachineStatus(nowNext) : MachineStatus.OK;

    const doc: any = {
      name: insertMachine.name,
      type: insertMachine.type,
      lastMaintenance: insertMachine.lastMaintenance || null,
      nextMaintenance: nowNext,
      status,
      maintenanceIntervalDays: insertMachine.maintenanceIntervalDays || 30,
      userId,
    };

    const res = await this.collection("machines").insertOne(doc);
    return { ...doc, id: res.insertedId.toString() } as unknown as Machine;
  }

  async updateMachine(userId: string, id: string, updateData: InsertMachine): Promise<Machine> {
    const objId = new ObjectId(id);
    const existing = await this.collection<any>("machines").findOne({ _id: objId, userId });
    if (!existing) throw new Error("Machine not found");

    const nextMaintenance = updateData.lastMaintenance
      ? calculateNextMaintenance(updateData.lastMaintenance, updateData.maintenanceIntervalDays || existing.maintenanceIntervalDays)
      : existing.nextMaintenance;
    const status = nextMaintenance ? calculateMachineStatus(nextMaintenance) : existing.status;

    const updated = {
      name: updateData.name,
      type: updateData.type,
      lastMaintenance: updateData.lastMaintenance || null,
      nextMaintenance,
      status,
      maintenanceIntervalDays: updateData.maintenanceIntervalDays || existing.maintenanceIntervalDays,
      userId,
    };

    await this.collection("machines").updateOne({ _id: objId }, { $set: updated });
    return { ...updated, id } as unknown as Machine;
  }

  async deleteMachine(userId: string, id: string): Promise<void> {
    const objId = new ObjectId(id);
    await this.collection("machines").deleteOne({ _id: objId, userId });
    // Note: This cleanup might be broad if machineId is not unique across users, but in practice id is unique
    await this.collection("maintenanceLogs").deleteMany({ machineId: id });
  }

  async getMaintenanceLogs(userId: string, machineId?: string): Promise<MaintenanceLog[]> {
    if (machineId) {
      const machine = await this.getMachine(userId, machineId);
      if (!machine) return [];
      const items = await this.collection<any>("maintenanceLogs").find({ machineId }).toArray();
      return items.map((it: any) => ({ ...it, id: it._id.toString() }));
    }

    const userMachines = await this.getMachines(userId);
    const machineIds = userMachines.map(m => m.id);
    const items = await this.collection<any>("maintenanceLogs").find({ machineId: { $in: machineIds } }).toArray();
    return items.map((it: any) => ({ ...it, id: it._id.toString() }));
  }

  async createMaintenanceLog(userId: string, insertLog: InsertMaintenanceLog): Promise<MaintenanceLog> {
    const machine = await this.getMachine(userId, insertLog.machineId);
    if (!machine) throw new Error("Machine not found");

    const doc: any = { ...insertLog };
    const res = await this.collection("maintenanceLogs").insertOne(doc);

    // update machine next maintenance and status
    const nextMaintenance = calculateNextMaintenance(insertLog.date, machine.maintenanceIntervalDays);
    const status = calculateMachineStatus(nextMaintenance);
    await this.collection("machines").updateOne(
      { _id: new ObjectId(insertLog.machineId) },
      { $set: { lastMaintenance: insertLog.date, nextMaintenance, status } }
    );

    return { ...doc, id: res.insertedId.toString() } as unknown as MaintenanceLog;
  }

  async updateMachineStatus(userId: string, machineId: string): Promise<void> {
    const machineDoc = await this.getMachine(userId, machineId);
    if (machineDoc && machineDoc.nextMaintenance) {
      const status = calculateMachineStatus(machineDoc.nextMaintenance);
      await this.collection("machines").updateOne({ _id: new ObjectId(machineId) }, { $set: { status } });
    }
  }
}

// choose storage based on environment variable MONGO_URL, fallback to MemStorage
let storageImpl: IStorage;
const mongoUrl = process.env.MONGO_URL || "mongodb://localhost:27017";

async function initStorage(): Promise<IStorage> {
  try {
    const client = new MongoClient(mongoUrl);
    await client.connect();
    // ping to ensure connection
    await client.db().command({ ping: 1 });
    return new MongoStorage(client, process.env.MONGO_DB_NAME || "factorytrack");
  } catch (err) {
    // if mongo not available, fallback to memory storage
    return new MemStorage();
  }
}

// simple eager initialization: consumers import { storage } and get a promise-like
// but to keep current API, export a storage proxy that buffers until init completes
class StorageProxy implements IStorage {
  private implPromise: Promise<IStorage>;
  constructor() {
    this.implPromise = initStorage();
  }
  private async impl() { return this.implPromise; }
  
  async getUser(id: string) { return (await this.impl()).getUser(id); }
  async getUserByUsername(u: string) { return (await this.impl()).getUserByUsername(u); }
  async createUser(u: InsertUser) { return (await this.impl()).createUser(u); }

  async getMachines(userId: string) { return (await this.impl()).getMachines(userId); }
  async getMachine(userId: string, id: string) { return (await this.impl()).getMachine(userId, id); }
  async createMachine(userId: string, m: InsertMachine) { return (await this.impl()).createMachine(userId, m); }
  async updateMachine(userId: string, id: string, m: InsertMachine) { return (await this.impl()).updateMachine(userId, id, m); }
  async deleteMachine(userId: string, id: string) { return (await this.impl()).deleteMachine(userId, id); }
  
  async getMaintenanceLogs(userId: string, mid?: string) { return (await this.impl()).getMaintenanceLogs(userId, mid); }
  async createMaintenanceLog(userId: string, l: InsertMaintenanceLog) { return (await this.impl()).createMaintenanceLog(userId, l); }
  
  async updateMachineStatus(userId: string, id: string) { return (await this.impl()).updateMachineStatus(userId, id); }
}

export const storage: IStorage = new StorageProxy();
