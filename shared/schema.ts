import { z } from "zod";

// Machine status enum for type safety
export const MachineStatus = {
  OK: "OK",
  DUE_SOON: "Due Soon",
  OVERDUE: "Overdue",
} as const;

export type MachineStatusType = typeof MachineStatus[keyof typeof MachineStatus];

// Zod enum for validation
const machineStatusEnum = z.enum([MachineStatus.OK, MachineStatus.DUE_SOON, MachineStatus.OVERDUE]);

// User schema for database
export const userSchema = z.object({
  id: z.string(),
  username: z.string().min(3, "Username must be at least 3 characters"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export type User = z.infer<typeof userSchema>;

// Insert user schema (for signup)
export const insertUserSchema = userSchema.pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;

export const insertMachineSchema = z.object({
  name: z.string().min(1, "Machine name is required"),
  type: z.string().min(1, "Machine type is required"),
  lastMaintenance: z.string().optional().nullable(),
  maintenanceIntervalDays: z.coerce.number().int().min(1).default(30),
  userId: z.string().optional(), // Now associated with a user
});

export const updateMachineSchema = z.object({
  name: z.string().min(1, "Machine name is required"),
  type: z.string().min(1, "Machine type is required"),
  lastMaintenance: z.string().optional().nullable(),
  maintenanceIntervalDays: z.coerce.number().int().min(1).optional(),
});

export type InsertMachine = z.infer<typeof insertMachineSchema>;
export type UpdateMachine = z.infer<typeof updateMachineSchema>;

export type Machine = {
  id: string;
  name: string;
  type: string;
  lastMaintenance: string | null;
  nextMaintenance: string | null;
  status: string;
  maintenanceIntervalDays: number;
  userId: string; // Associated with a user
};

export const insertMaintenanceLogSchema = z.object({
  machineId: z.string().min(1, "Machine is required"),
  date: z.string().min(1, "Date is required"),
  notes: z.string().min(1, "Notes are required"),
  performedBy: z.string().min(1, "Technician name is required"),
});

export type InsertMaintenanceLog = z.infer<typeof insertMaintenanceLogSchema>;
export type MaintenanceLog = {
  id: string;
  machineId: string;
  performedBy: string;
  date: string;
  notes: string;
};

export { machineStatusEnum };
