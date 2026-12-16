import { Module, VersioningType } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { SwaggerModule } from '@nestjs/swagger';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { AdminModule } from '../src/admin/admin.module';
import { AuthModule } from '../src/auth/auth.module';
import { CollectModule } from '../src/collect/collect.module';
import { buildSwaggerConfig } from '../src/configure-swagger';
import { HealthModule } from '../src/health/health.module';
import { ListsModule } from '../src/lists/lists.module';
import { MoviesModule } from '../src/movies/movies.module';
import { PipelineModule } from '../src/pipeline/pipeline.module';
import { StatsModule } from '../src/stats/stats.module';
import { UsersModule } from '../src/users/users.module';

const CHEMIN = process.argv[2] ?? 'docs/remise/openapi.json';
const SORTIE = resolve(process.cwd(), CHEMIN);

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
    MongooseModule.forRoot('mongodb://127.0.0.1:1/openapi'),
    HealthModule,
    MoviesModule,
    PipelineModule,
    AdminModule,
    CollectModule,
    ListsModule,
    StatsModule,
    UsersModule,
    AuthModule,
  ],
})
class OpenApiModule {}

async function generer(): Promise<void> {
  const app = await NestFactory.create(OpenApiModule, {
    preview: true,
    logger: false,
  });

  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  const document = SwaggerModule.createDocument(app, buildSwaggerConfig());

  mkdirSync(dirname(SORTIE), { recursive: true });
  writeFileSync(SORTIE, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

  await app.close();

  process.stdout.write(
    `OpenAPI ${document.info.version} : ${Object.keys(document.paths).length} chemins écrits dans ${CHEMIN}\n`,
  );
}

generer().catch((erreur: unknown) => {
  process.stderr.write(`${String(erreur)}\n`);
  process.exit(1);
});
