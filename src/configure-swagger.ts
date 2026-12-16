import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function buildSwaggerConfig() {
  return new DocumentBuilder()
    .setTitle('MovieAnalytics API')
    .setDescription(
      "API REST de collecte, traitement et consultation de données de films (source : TMDB).\n\nPour appeler les routes protégées (cadenas), appelez d'abord POST /auth/tokens avec votre courriel et votre mot de passe, pour obtenir accessToken. En développement et en test, le nouveau jeton est appliqué automatiquement dans Swagger UI. Sinon, cliquez sur Authorize et collez accessToken sans écrire « Bearer ».",
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description:
          'Jeton JWT obtenu avec POST /auth/tokens (sans le mot « Bearer »).',
      },
      'bearer',
    )
    .addTag('Health', 'État du service')
    .addTag('Auth', 'Obtention du jeton JWT')
    .addTag('Users', 'Comptes utilisateurs')
    .addTag('Movies', 'Catalogue de films')
    .addTag('Stats', 'Résultats Gold pour le tableau de bord utilisateur')
    .addTag('Pipeline', 'Collecte et traitement des données (administrateur)')
    .build();
}

export function configureSwagger(app: INestApplication): void {
  const config = buildSwaggerConfig();

  const documentFactory = () => SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('docs', app, documentFactory, {
    jsonDocumentUrl: 'docs/openapi.json',
    customSiteTitle: 'MovieAnalytics API - Documentation',
    swaggerOptions: {
      persistAuthorization: process.env.NODE_ENV !== 'production',
      // Cette fonction est sérialisée par NestJS et exécutée dans Swagger UI.
      ...(process.env.NODE_ENV !== 'production' ? { responseInterceptor: function (response: {
        url?: string;
        status?: number;
        obj?: unknown;
        body?: unknown;
        data?: unknown;
        text?: string;
      }) {
        const browser = globalThis as unknown as {
          location: { origin: string };
          ui?: { preauthorizeApiKey: (scheme: string, token: string) => unknown };
        };

        try {
          if (!response.url || response.status !== 201) return response;
          const url = new URL(response.url, browser.location.origin);
          if (
            url.origin !== browser.location.origin ||
            url.pathname !== '/api/v1/auth/tokens'
          ) {
            return response;
          }

          const raw = response.obj ?? response.body ?? response.data ?? response.text;
          const body = (typeof raw === 'string' ? JSON.parse(raw) : raw) as
            | { accessToken?: unknown }
            | undefined;

          if (
            typeof body?.accessToken === 'string' &&
            body.accessToken.length > 0
          ) {
            browser.ui?.preauthorizeApiKey('bearer', body.accessToken);
          }
        } catch {
          // Ne pas modifier la réponse de l'API en cas d'erreur de Swagger.
        }
        return response;
      } } : {}),
    },
  });
}
