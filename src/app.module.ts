import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from './users/users.module.js';
import { ExcursionsModule } from './excursions/excursions.module.js';
import { ExcursionTypesModule } from './excursion-types/excursion-types.module.js';
import { HotelsModule } from './hotels/hotels.module.js';
import { BusToursModule } from './bus-tours/bus-tours.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UploadModule } from './upload/upload.module.js';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ApiResponseInterceptor } from './common/interceptors/response.interceptor.js';
import { ToursModule } from './tours/tours.module.js';
import { HealthModule } from './health/health.module.js';
import { validateEnv } from './config/env.validation.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: '.env',
      isGlobal: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: `mongodb://${config.get('MONGODB_HOST')}:${config.get('MONGODB_PORT')}/${config.get('MONGODB_DATABASE_NAME')}`,
        user: config.get('MONGODB_USERNAME'),
        pass: config.get('MONGODB_PASSWORD'),
        authSource: 'admin',
      }),
    }),
    UsersModule,
    ExcursionsModule,
    ExcursionTypesModule,
    HotelsModule,
    AuthModule,
    UploadModule,
    BusToursModule,
    ToursModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ApiResponseInterceptor,
    },
  ],
})
export class AppModule {}
