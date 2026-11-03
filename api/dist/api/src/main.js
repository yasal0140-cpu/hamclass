"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.setGlobalPrefix('api/v1', {
        exclude: [{ path: 'health', method: common_1.RequestMethod.GET }],
    });
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        transform: true,
    }));
    app.enableCors({
        origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
        methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
        credentials: true,
    });
    const openApiConfig = new swagger_1.DocumentBuilder()
        .setTitle('University Tutoring API')
        .setDescription('Course-project API contract. Payments are simulated.')
        .setVersion('1.0')
        .addServer('/api/v1')
        .addCookieAuth('session')
        .build();
    const openApiDocument = swagger_1.SwaggerModule.createDocument(app, openApiConfig, {
        ignoreGlobalPrefix: true,
    });
    swagger_1.SwaggerModule.setup('docs', app, openApiDocument, {
        useGlobalPrefix: true,
        jsonDocumentUrl: 'openapi.json',
    });
    const port = process.env.PORT || 3001;
    await app.listen(port);
    console.log(`🚀 API running on http://localhost:${port}`);
}
bootstrap();
//# sourceMappingURL=main.js.map