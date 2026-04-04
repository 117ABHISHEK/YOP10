import { MongoClient, ObjectId } from "mongodb";
import { MachineStatus } from "../shared/schema.js";
import { calculateMachineStatus, calculateNextMaintenance } from "../client/src/services/status.js";
import { scrypt, randomBytes } from "crypto";
import { promisify } from "util";

const scryptAsync = promisify(scrypt);

// Connection URI - override with environment variable if needed
const mongoUrl = process.env.MONGO_URL || "mongodb://localhost:27017";
const dbName = process.env.MONGO_DB_NAME || "factorytrack";

const today = new Date();

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

const sampleMachines = [
  {
    name: "CNC Lathe #1",
    type: "CNC Lathe",
    lastMaintenance: new Date(today.getTime() - 45 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
  {
    name: "Hydraulic Press #2",
    type: "Hydraulic Press",
    lastMaintenance: new Date(today.getTime() - 28 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
  {
    name: "Conveyor Belt #3",
    type: "Conveyor System",
    lastMaintenance: new Date(today.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
  {
    name: "Welding Robot #4",
    type: "Robotic Welder",
    lastMaintenance: new Date(today.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
  {
    name: "Assembly Line #5",
    type: "Assembly Line",
    lastMaintenance: new Date(today.getTime() - 32 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
  {
    name: "Industrial Oven #6",
    type: "Thermal System",
    lastMaintenance: new Date(today.getTime() - 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 20,
  },
  {
    name: "Injection molder #7",
    type: "Molding Machine",
    lastMaintenance: new Date(today.getTime() - 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 45,
  },
  {
    name: "Air Compressor #8",
    type: "Pneumatic System",
    lastMaintenance: new Date(today.getTime() - 85 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 90,
  },
  {
    name: "Packaging Robot #9",
    type: "Robotic Arm",
    lastMaintenance: new Date(today.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
  {
    name: "Plasma Cutter #10",
    type: "Cutting Machine",
    lastMaintenance: new Date(today.getTime() - 120 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 60,
  },
  {
    name: "Drill Press #11",
    type: "Machining",
    lastMaintenance: new Date(today.getTime() - 25 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
  {
    name: "Forklift #12",
    type: "Logistics",
    lastMaintenance: new Date(today.getTime() - 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 180,
  },
  {
    name: "Water Pump #13",
    type: "Utility",
    lastMaintenance: new Date(today.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 15,
  },
  {
    name: "Grinder #14",
    type: "Finishing Machine",
    lastMaintenance: new Date(today.getTime() - 40 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
  {
    name: "Coolant System #15",
    type: "Auxiliary System",
    lastMaintenance: new Date(today.getTime() - 12 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    maintenanceIntervalDays: 30,
  },
];

async function seed() {
  const client = new MongoClient(mongoUrl);
  try {
    console.log(`Connecting to MongoDB at ${mongoUrl}...`);
    await client.connect();
    console.log("✓ Connected to MongoDB");
    const db = client.db(dbName);
    
    // Clear collections for fresh start
    console.log("Clearing collections for fresh start...");
    await db.collection("users").deleteMany({});
    await db.collection("machines").deleteMany({});
    await db.collection("maintenanceLogs").deleteMany({});

    // Create demo users
    const demoPassword = await hashPassword("password123");
    const users = [
      {
        username: "admin",
        password: demoPassword,
      },
      {
        username: "supervisor",
        password: demoPassword,
      },
      {
        username: "technician",
        password: demoPassword,
      }
    ];

    const userResult = await db.collection("users").insertMany(users);
    const userIds = Object.values(userResult.insertedIds);
    const adminId = userIds[0].toString();
    const supervisorId = userIds[1].toString();

    console.log(`✓ Inserted ${userResult.insertedCount} users (Password for all: password123)`);

    // Assign machines to different users
    const machinesToInsert = sampleMachines.map((machine, index) => {
      const nextMaintenance = calculateNextMaintenance(machine.lastMaintenance, machine.maintenanceIntervalDays);
      const status = calculateMachineStatus(nextMaintenance);
      // Give first 10 to admin, last 5 to supervisor
      const userId = index < 10 ? adminId : supervisorId;
      return {
        ...machine,
        nextMaintenance,
        status,
        userId,
      };
    });

    const result = await db.collection("machines").insertMany(machinesToInsert);
    console.log(`✓ Inserted ${result.insertedCount} machines (split between admin and supervisor)`);

    // Insert some sample logs for the machines
    const machineIds = Object.values(result.insertedIds);
    const sampleLogs = [
      {
        machineId: machineIds[0].toString(),
        date: new Date(today.getTime() - 75 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        notes: "Routine calibration and lubrication of axis motors.",
        performedBy: "John Smith",
      },
      {
        machineId: machineIds[0].toString(),
        date: new Date(today.getTime() - 45 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        notes: "Replaced primary cutting tool assembly and checked coolant pump.",
        performedBy: "Sarah Johnson",
      },
      {
        machineId: machineIds[1].toString(),
        date: new Date(today.getTime() - 28 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        notes: "Hydraulic fluid flush and filter replacement.",
        performedBy: "Mike Brown",
      },
      {
        machineId: machineIds[10].toString(), // Machine belonging to supervisor
        date: new Date(today.getTime() - 25 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        notes: "Belt tension adjustment and sensor cleaning.",
        performedBy: "John Smith",
      },
    ];

    const logResult = await db.collection("maintenanceLogs").insertMany(sampleLogs);
    console.log(`✓ Inserted ${logResult.insertedCount} maintenance logs`);

    console.log("\n==================================");
    console.log("🚀 Seeding completed successfully!");
    console.log("Admin Username: admin");
    console.log("Supervisor Username: supervisor");
    console.log("Technician Username: technician (Has no machines)");
    console.log("Password for all: password123");
    console.log("==================================\n");
  } catch (error) {
    console.error("❌ Error seeding database:", error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

seed();
