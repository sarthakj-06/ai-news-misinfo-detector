"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const argon2 = __importStar(require("argon2"));
const prisma = new client_1.PrismaClient();
const ROLES = [
    { name: 'user', permissions: ['investigation:create', 'investigation:read', 'investigation:delete:own', 'collection:manage:own', 'report:export', 'share:create', 'share:revoke:own'] },
    { name: 'admin', permissions: ['admin:users:read', 'admin:jobs:read', 'admin:jobs:retry', 'admin:providers:read', 'admin:usage:read', 'admin:audit:read', 'admin:rate-limits:read'] },
    { name: 'superadmin', permissions: ['admin:users:suspend', 'admin:roles:assign'] },
];
async function main() {
    const nodeEnv = process.env['NODE_ENV'] ?? 'development';
    if (nodeEnv === 'production') {
        console.error('[SEED] Refusing to run seed in production environment');
        process.exit(1);
    }
    console.log('[SEED] Seeding roles and permissions...');
    // Upsert all permissions
    const allPermissions = ROLES.flatMap((r) => r.permissions);
    const uniquePermissions = [...new Set(allPermissions)];
    for (const key of uniquePermissions) {
        await prisma.permission.upsert({
            where: { key },
            update: {},
            create: { key },
        });
    }
    // Upsert roles and attach permissions
    for (const { name, permissions } of ROLES) {
        const role = await prisma.role.upsert({
            where: { name },
            update: {},
            create: { name },
        });
        for (const key of permissions) {
            const permission = await prisma.permission.findUnique({ where: { key } });
            if (!permission)
                continue;
            await prisma.rolePermission.upsert({
                where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
                update: {},
                create: { roleId: role.id, permissionId: permission.id },
            });
        }
    }
    console.log('[SEED] Roles and permissions seeded');
    // Seed admin user if env vars are set
    const adminEmail = process.env['SEED_ADMIN_EMAIL'];
    const adminPassword = process.env['SEED_ADMIN_PASSWORD'];
    if (adminEmail && adminPassword) {
        console.log(`[SEED] Creating admin user: ${adminEmail}`);
        const passwordHash = await argon2.hash(adminPassword, {
            type: argon2.argon2id,
            memoryCost: 65536,
            timeCost: 3,
            parallelism: 4,
        });
        const adminUser = await prisma.user.upsert({
            where: { email: adminEmail.toLowerCase() },
            update: {},
            create: {
                email: adminEmail.toLowerCase(),
                name: 'Admin',
                passwordHash,
                emailVerifiedAt: new Date(),
                status: 'ACTIVE',
            },
        });
        // Assign admin and user roles
        const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
        const userRole = await prisma.role.findUnique({ where: { name: 'user' } });
        for (const role of [adminRole, userRole]) {
            if (!role)
                continue;
            await prisma.userRole.upsert({
                where: { userId_roleId: { userId: adminUser.id, roleId: role.id } },
                update: {},
                create: { userId: adminUser.id, roleId: role.id },
            });
        }
        console.log(`[SEED] Admin user created: ${adminEmail}`);
    }
    else {
        console.log('[SEED] SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set — skipping admin user');
    }
    console.log('[SEED] Done');
}
main()
    .catch((err) => {
    console.error('[SEED] Error:', err);
    process.exit(1);
})
    .finally(() => prisma.$disconnect());
//# sourceMappingURL=seed.js.map