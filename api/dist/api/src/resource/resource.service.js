"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const resource_order_machine_1 = require("./resource-order.machine");
const uuid_1 = require("uuid");
const shared_1 = require("shared");
let ResourceService = class ResourceService {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createSeller(data) {
        if ([data.title, data.course, data.description].some((value) => value && (0, shared_1.containsProhibitedPublicText)(value))) {
            throw new common_1.BadRequestException('Contact details and off-platform payment prompts are not allowed');
        }
        const resource = await this.prisma.resource.create({
            data: {
                id: (0, uuid_1.v4)(),
                sellerId: data.sellerId,
                title: data.title,
                course: data.course,
                type: data.type,
                condition: data.condition,
                price: data.price,
                stock: 1,
                isDigital: data.isDigital ?? true,
                description: data.description,
            },
        });
        return resource;
    }
    async findById(resourceId) {
        return this.prisma.resource.findUnique({
            where: { id: resourceId, deletedAt: null },
        });
    }
    async findByCourse(course) {
        return this.prisma.resource.findMany({
            where: { course, deletedAt: null },
            orderBy: { createdAt: 'desc' },
        });
    }
    async findAll() {
        return this.prisma.resource.findMany({
            where: { deletedAt: null },
            orderBy: { createdAt: 'desc' },
        });
    }
    async createOrder(buyerId, resourceId, idempotencyKey) {
        if (!idempotencyKey.trim()) {
            throw new common_1.BadRequestException('An idempotency key is required');
        }
        return this.prisma.$transaction(async (transaction) => {
            const existing = await transaction.resourceOrder.findUnique({
                where: { idempotencyKey },
            });
            if (existing) {
                if (existing.buyerId !== buyerId ||
                    existing.resourceId !== resourceId) {
                    throw new common_1.BadRequestException('Order idempotency key was reused with different details');
                }
                return existing;
            }
            const transition = (0, resource_order_machine_1.transitionResourceOrder)('new', 'create', 'buyer');
            const reserved = await transaction.resource.updateMany({
                where: { id: resourceId, deletedAt: null, stock: { gt: 0 } },
                data: { stock: { decrement: 1 } },
            });
            if (reserved.count !== 1) {
                throw new common_1.BadRequestException('Resource is out of stock');
            }
            const resource = await transaction.resource.findUnique({
                where: { id: resourceId },
                include: {
                    seller: { select: { id: true, name: true, username: true } },
                },
            });
            const buyer = await transaction.user.findUnique({
                where: { id: buyerId },
                select: { id: true, name: true, username: true },
            });
            if (!resource || !buyer) {
                throw new common_1.BadRequestException('Resource or buyer not found');
            }
            return transaction.resourceOrder.create({
                data: {
                    buyerId,
                    resourceId,
                    status: transition.state,
                    price: resource.price,
                    idempotencyKey,
                    createdById: buyerId,
                    priceSnapshot: { currency: 'IRR', amount: resource.price },
                    commissionPolicySnapshot: {
                        version: 'resource-v1',
                        rateBps: 0,
                        currency: 'IRR',
                    },
                    buyerSnapshot: buyer,
                    sellerSnapshot: resource.seller,
                    resourceSnapshot: {
                        id: resource.id,
                        title: resource.title,
                        course: resource.course,
                        type: resource.type,
                    },
                },
            });
        }, { isolationLevel: 'Serializable' });
    }
    async update(resourceId, data) {
        if ([data.title, data.course, data.description].some((value) => typeof value === 'string' && (0, shared_1.containsProhibitedPublicText)(value))) {
            throw new common_1.BadRequestException('Contact details and off-platform payment prompts are not allowed');
        }
        return this.prisma.resource.update({
            where: { id: resourceId },
            data,
        });
    }
    async delete(resourceId) {
        return this.prisma.resource.update({
            where: { id: resourceId },
            data: { deletedAt: new Date(), status: 'archived' },
        });
    }
};
ResourceService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], ResourceService);
exports.default = ResourceService;
//# sourceMappingURL=resource.service.js.map