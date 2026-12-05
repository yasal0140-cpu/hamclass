import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { SecurityHeadersMiddleware } from './security/security-headers.middleware';
import { HttpsEnforcementMiddleware } from './security/https-enforcement.middleware';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.disable('x-powered-by');
  if (process.env.TRUST_PROXY === 'true') {
    // Required for correct req.secure / X-Forwarded-Proto behind a TLS proxy.
    expressApp.set('trust proxy', 1);
  }

  // Applied at the Express level (before Swagger routes) so every response,
  // including /docs and the short /api aliases, carries the same protections.
  const securityHeaders = new SecurityHeadersMiddleware();
  const httpsEnforcement = new HttpsEnforcementMiddleware();
  app.use(httpsEnforcement.use.bind(httpsEnforcement));
  app.use(securityHeaders.use.bind(securityHeaders));

  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: 'health/live', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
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
  expressApp.get(
    '/docs',
    (_request: unknown, response: { redirect(url: string): void }) => {
      response.redirect('/api/v1/docs');
    },
  );
  expressApp.use(
    (request: { url: string }, _response: unknown, next: () => void) => {
      if (
        request.url.startsWith('/api/') &&
        !request.url.startsWith('/api/v1/')
      ) {
        request.url = `/api/v1${request.url.slice('/api'.length)}`;
      }
      next();
    },
  );

  const port = process.env.PORT || 3001;

  await app.listen(port);
  console.log(`🚀 API running on http://localhost:${port}`);
}

bootstrap();
