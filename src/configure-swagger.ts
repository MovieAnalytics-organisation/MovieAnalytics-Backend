import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function configureSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('MovieAnalytics API')
    .setDescription(
      "API REST de collecte, traitement et consultation de données de films (source : TMDB).\n\nPour appeler les routes protégées (cadenas), appelez d'abord POST /auth/tokens avec votre courriel et votre mot de passe, puis copiez la valeur de accessToken dans la réponse. Cliquez ensuite sur le bouton Authorize et collez le jeton tel quel, sans écrire « Bearer ».",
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

  const documentFactory = () => SwaggerModule.createDocument(app, config);

  SwaggerModule.setup('docs', app, documentFactory, {
    jsonDocumentUrl: 'docs/openapi.json',
    customSiteTitle: 'MovieAnalytics API - Documentation',
    swaggerOptions: { persistAuthorization: true },
  });
}
