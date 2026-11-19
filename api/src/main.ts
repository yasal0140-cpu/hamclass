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

  // Course-demo convenience aliases. The canonical contract stays under
  // /api/v1 (and Swagger under /api/v1/docs); these aliases keep the short
  // URLs in README/DEMO working: /docs -> /api/v1/docs and
  // /api/<route> -> /api/v1/<route>.
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.get('/docs', (_request: unknown, response: { redirect(url: string): void }) => {
    response.redirect('/api/v1/docs');
  });
  expressApp.use((request: { url: string }, _response: unknown, next: () => void) => {
    if (request.url.startsWith('/api/') && !request.url.startsWith('/api/v1/')) {
      request.url = `/api/v1${request.url.slice('/api'.length)}`;
    }
    next();
  });

  const port = process.env.PORT || 3001;

  await app.listen(port);
  console.log(`🚀 API running on http://localhost:${port}`);
}

bootstrap();
