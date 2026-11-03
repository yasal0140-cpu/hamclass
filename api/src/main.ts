import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1', {
    exclude: [{ path: 'health', method: RequestMethod.GET }],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  // Enable CORS for development
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  const openApiConfig = new DocumentBuilder()
    .setTitle('University Tutoring API')
    .setDescription('Course-project API contract. Payments are simulated.')
    .setVersion('1.0')
    .addServer('/api/v1')
    .addCookieAuth('session')
    .build();
  const openApiDocument = SwaggerModule.createDocument(app, openApiConfig, {
    ignoreGlobalPrefix: true,
  });
  SwaggerModule.setup('docs', app, openApiDocument, {
    useGlobalPrefix: true,
    jsonDocumentUrl: 'openapi.json',
  });

  const port = process.env.PORT || 3001;

  await app.listen(port);
  console.log(`🚀 API running on http://localhost:${port}`);
}

bootstrap();
