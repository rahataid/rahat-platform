//rahat-platform/apps/rahat/src/projects/project.controller.ts
// This Source Code Form is subject to the terms of the Mozilla Public License, v. 2.0.
// If a copy of the MPL was not distributed with this file, You can obtain one at http://mozilla.org/MPL/2.0/.
/**
 * This is not a production server yet!
 * This is only a minimal backend to get started.
 */
import * as bodyParser from 'body-parser';

import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestApplication, NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ResponseTransformInterceptor } from '@rahataid/extensions';
import { APP } from '@rahataid/sdk';
import { getTrustProxy } from '@rumsan/extensions/utilities';
import helmet from 'helmet';
import { WinstonModule } from 'nest-winston';
import { AppModule } from './app/app.module';
import { AuditExceptionFilter } from './audit/audit.exception-filter';
import { AuditInterceptor } from './audit/audit.interceptor';
import { CorsConfigService } from './configs/cors.config';
import { loggerInstance } from './logger/winston.logger';
// import { GlobalExceptionFilter } from './utils/exceptions/rpcException.filter';

async function bootstrap() {
  const _logger = new Logger(NestApplication.name);
  const configService = new ConfigService();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: WinstonModule.createLogger({
      instance: loggerInstance,
    }),
  });

  const globalPrefix = 'v1';

  // Configure CORS using dedicated service
  const corsConfigService = new CorsConfigService(configService);
  app.enableCors(corsConfigService.createCorsOptions());

  const microservice = app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.REDIS,
    options: {
      host: configService.get('REDIS_HOST'),
      port: configService.get('REDIS_PORT'),
      password: configService.get('REDIS_PASSWORD'),
    },
  });
  app.set('trust proxy', getTrustProxy());


  app.use(
    helmet({
      contentSecurityPolicy: false,
      hsts: {
        maxAge: 31536000, // 1 year in seconds
        includeSubDomains: true,
        preload: true,
      },
    })
  );

  // app.use(bodyParser.raw({ type: 'application/octet-stream' }));
  app.use(bodyParser.raw({ type: 'application/octet-stream', limit: '50mb' }));

  // increase limit of payload size
  app.use(bodyParser.json({ limit: '500mb' }));
  app.use(bodyParser.urlencoded({ limit: '500mb', extended: true }));

  //must have this if you want to implicit conversion of string to number in dto
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    })
  );
  // AuditExceptionFilter is GlobalCustomExceptionFilter plus auditing of failed and denied calls.
  // Both audit classes come from DI and are registered here, not as APP_FILTER/APP_INTERCEPTOR,
  // so they apply to HTTP only and not to the Redis @MessagePattern handlers.
  app.useGlobalFilters(app.get(AuditExceptionFilter));
  // AuditInterceptor goes after ResponseTransformInterceptor so it sees the raw handler result.
  app.useGlobalInterceptors(new ResponseTransformInterceptor(), app.get(AuditInterceptor));
  app.setGlobalPrefix(globalPrefix);
  app.disable('etag');
  app.enableShutdownHooks();


  const port = process.env.PORT || 3333;

  if (process.env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Rahat Core')
      .setDescription('API service for Rahat Core')
      .setVersion('1.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: APP.JWT_BEARER },
        APP.JWT_BEARER
      )
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('swagger', app, document);
  }

  await app.startAllMicroservices();
  await app.listen(port);
  _logger.log(
    `🚀 Application is running on: http://localhost:${port}/${globalPrefix}`
  );
  _logger.log(`Swagger UI: http://localhost:${port}/swagger`);
}

bootstrap();
