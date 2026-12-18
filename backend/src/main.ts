import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as path from 'path';
import * as fs from 'fs';
import { AppModule } from './app.module';
import { isOriginAllowed } from './common/utils/env.util';

async function bootstrap() {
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

  if (!isVercel && fs.existsSync(uploadsDir)) {
    app.useStaticAssets(uploadsDir, {
      prefix: '/uploads/',
    });
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Swagger OpenAPI Interactive UI
  const config = new DocumentBuilder()
    .setTitle('Eqdili (اقضيلي) API')
    .setDescription('On-Demand Local Services Marketplace API Gateway for Algeria')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`🚀 Eqdili API Gateway running on: http://0.0.0.0:${port}/api/v1 (Local: http://localhost:${port}/api/v1)`);
  console.log(`📚 Swagger API Docs & Tester: http://localhost:${port}/api/docs`);
  console.log(`📂 Static Uploads served at: http://localhost:${port}/uploads/`);
}

bootstrap();
