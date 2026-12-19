import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as path from 'path';
import * as fs from 'fs';
import { AppModule } from './app.module';
import { isOriginAllowed, isProductionRuntime } from './common/utils/env.util';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const isVercel = Boolean(process.env.VERCEL);
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  if (!isVercel && !fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });

  app.setGlobalPrefix('api/v1');

  app.enableCors({
    origin: (origin, callback) => {
      callback(null, isOriginAllowed(origin));
    },
    credentials: true,
  });

  // Never serve uploads/documents statically; expose only public media subfolders in local dev.
  if (!isVercel) {
    for (const publicSub of ['images', 'audio']) {
      const subDir = path.join(uploadsDir, publicSub);
      if (!fs.existsSync(subDir)) {
        fs.mkdirSync(subDir, { recursive: true });
      }
      app.useStaticAssets(subDir, {
        prefix: `/uploads/${publicSub}/`,
      });
    }
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Swagger OpenAPI Interactive UI (disabled in production unless explicitly enabled)
  if (!isProductionRuntime() || process.env.ENABLE_SWAGGER === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Eqdili (اقضيلي) API')
      .setDescription('On-Demand Local Services Marketplace API Gateway for Algeria')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');
  logger.log(`Eqdili API Gateway running on port ${port} (/api/v1)`);
  if (!isProductionRuntime() || process.env.ENABLE_SWAGGER === 'true') {
    logger.log(`Swagger API Docs enabled at /api/docs`);
  }
}

bootstrap();
