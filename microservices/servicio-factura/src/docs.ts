import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { FacturaModule } from './modules/factura/factura.module.js';

export function documentInvoices(app: INestApplication) {
    const config = new DocumentBuilder()
        .setTitle('Mercado Verde · Facturas')
        .setDescription('Para probar las operaciones, abre Swagger desde el Gateway y autoriza con el JWT devuelto por POST /api/auth/login.')
        .setVersion('1.0.0')
        .addServer('/')
        .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'JWT')
        .build();
    let document: ReturnType<typeof SwaggerModule.createDocument> | undefined;
    const buildDocument = () => document ??= SwaggerModule.createDocument(
        app, config, {
        include: [FacturaModule]
    });

    for (const path of ['doc', 'docs', 'facturas/doc']) {
        SwaggerModule.setup(path, app, buildDocument, {
            jsonDocumentUrl: path === 'docs' ? '/docs-json' : `/${path}/openapi.json`,
            raw: ['json'],
            customSiteTitle: 'Mercado Verde · Facturas',
            swaggerOptions: { persistAuthorization: false, validatorUrl: null },
        });
    }
}
