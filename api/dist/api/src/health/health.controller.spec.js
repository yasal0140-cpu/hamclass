"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const testing_1 = require("@nestjs/testing");
const supertest_1 = __importDefault(require("supertest"));
const health_module_1 = require("./health.module");
describe('GET /health', () => {
    let app;
    beforeAll(async () => {
        const moduleRef = await testing_1.Test.createTestingModule({
            imports: [health_module_1.HealthModule],
        }).compile();
        app = moduleRef.createNestApplication();
        app.setGlobalPrefix('api/v1', {
            exclude: [{ path: 'health', method: common_1.RequestMethod.GET }],
        });
        await app.init();
    });
    afterAll(async () => {
        await app.close();
    });
    it('returns a simple healthy response outside the API prefix', async () => {
        await (0, supertest_1.default)(app.getHttpServer())
            .get('/health')
            .expect(200)
            .expect({ status: 'ok' });
    });
});
//# sourceMappingURL=health.controller.spec.js.map