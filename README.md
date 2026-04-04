
# 🛠️ Smart Factory Maintenance Tracker

A robust, full-stack application for managing industrial machine maintenance schedules, tracking health metrics, and preventing equipment downtime. Now featuring a secure **Multi-User Authentication System**.

## ✨ Features

- **🔐 Secure Authentication**: Multi-level supervisor access with encrypted password storage (scrypt).
- **🛡️ Data Isolation**: Each user manages their own unique set of factory equipment and logs.
- **📊 Real-time Dashboard**: Monitor "Healthy", "Due Soon", and "Overdue" status at a glance.
- **📝 Maintenance Logs**: Full historical tracking for every machine.
- **📄 PDF Reporting**: Generate and download professional maintenance reports.
- **💾 Dual Storage**: Supports both **In-Memory (Dev)** and **MongoDB (Production)** storage layers.

## 🚀 Quick Start

### Prerequisites
- **Node.js**: 18+
- **MongoDB**: A running instance (local or remote) for persistent storage.

### 1. Installation
```powershell
npm install
```

### 2. Database Seeding
To test the multi-user functionality, seed the database with pre-configured accounts:
```powershell
npm run db:seed
```
*This creates the following test accounts (Password: `password123`):*
- `admin` (10 Machines)
- `supervisor` (5 Machines)
- `technician` (Fresh Account)

### 3. Start Development Server
```powershell
npm run dev
```
The app will be available at [http://127.0.0.1:5000](http://127.0.0.1:5000).

## ⚙️ Configuration

Set these environment variables if you need to override defaults:

| Variable | Description | Default |
| :--- | :--- | :--- |
| `MONGO_URL` | MongoDB Connection String | `mongodb://localhost:27017` |
| `MONGO_DB_NAME` | Database Name | `factorytrack` |
| `PORT` | Server Port | `5000` |
| `SESSION_SECRET` | Secret for session encryption | `smart-factory-secret-key` |

## 🏗️ Tech Stack

### Frontend
- **React + Vite**
- **Tailwind CSS + shadcn/ui**
- **React Query** (Server state management)
- **Lucide Icons**

### Backend
- **Express.js**
- **Passport.js** (Authentication & Session management)
- **MongoDB** (Native Driver)
- **Zod** (Schema validation)

## 📦 Build & Production

To generate a production-ready bundle:
```powershell
npm run build
npm run start
```

## 📜 License
MIT License - 2026 Industrial Solutions Tracker