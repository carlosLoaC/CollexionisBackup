// lib/swagger/swagger.helper.ts
import { DocumentBuilder, SwaggerCustomOptions } from '@nestjs/swagger';

export interface SwaggerConfig {
  serviceName: string;
  serviceDescription: string;
  version?: string;
  swaggerUrl?: string;
  tags?: string[];
}

/**
 * Crea configuración de Swagger consistente para todos los microservicios
 * @param config - Configuración del servicio
 * @returns DocumentBuilder configurado
 */
export function createSwaggerConfig(config: SwaggerConfig) {
  const {
    serviceName,
    serviceDescription,
    version = '1.0',
    swaggerUrl,
    tags = [],
  } = config;

  const builder = new DocumentBuilder()
    .setTitle(`Collexionis ${serviceName} API`)
    .setDescription(serviceDescription)
    .setVersion(version)
    .addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      name: 'Authorization',
      description: 'Enter JWT token',
      in: 'header',
    })
    .addTag(serviceName.toLowerCase(), `${serviceName} endpoints`);

  // Agregar tags adicionales si se proporcionan
  tags.forEach((tag) => builder.addTag(tag));

  // Configurar servidor según entorno
  if (swaggerUrl) {
    builder.addServer(swaggerUrl, 'LAN Development');
  }

  return builder.build();
}

/**
 * Opciones personalizadas para Swagger UI
 */
export const swaggerCustomOptions: SwaggerCustomOptions = {
  swaggerOptions: {
    persistAuthorization: true,
    displayRequestDuration: true,
    filter: true,
    showRequestHeaders: true,
    docExpansion: 'list',
    defaultModelsExpandDepth: 3,
    defaultModelExpandDepth: 3,
  },
  customSiteTitle: 'Collexionis API Documentation',
  customCss: `.swagger-ui .topbar { display: none }`,
};
