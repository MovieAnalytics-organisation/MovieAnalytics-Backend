
import {
    CanActivate,
    ExecutionContext,
    Injectable,
    ServiceUnavailableException,
    UnauthorizedException,
  } from '@nestjs/common';
  
  import { timingSafeEqual } from 'node:crypto';
  import type { Request } from 'express';
  
  @Injectable()
  export class AdminPipelineGuard implements CanActivate {
  
    // Vérifier si la requête est autorisée
    canActivate(context: ExecutionContext): boolean {
  
      // Lire la clé secrète dans le fichier .env
      const cleAttendue = process.env.ADMIN_PIPELINE_KEY;
  
      // Refuser l'accès si la protection est mal configurée
      if (!cleAttendue || cleAttendue.length < 32) {
        throw new ServiceUnavailableException(
          'Lancement manuel indisponible.',
        );
      }
  
      // Récupérer la requête HTTP
      const requete = context.switchToHttp()
        .getRequest<Request>();
  
      // Lire la clé envoyée par le client
      const cleFournie = requete.header(
        'x-admin-pipeline-key',
      );
  
      if (!cleFournie) {
        throw new UnauthorizedException(
          'Clé administrateur requise.',
        );
      }
  
      // Comparer les deux clés
      const attendu = Buffer.from(cleAttendue);
      const fourni = Buffer.from(cleFournie);
  
      const valide =
        attendu.length === fourni.length &&
        timingSafeEqual(attendu, fourni);
  
      if (!valide) {
        throw new UnauthorizedException(
          'Accès administrateur refusé.',
        );
      }
  
      // Autoriser la requête
      return true;
    }
  }
  