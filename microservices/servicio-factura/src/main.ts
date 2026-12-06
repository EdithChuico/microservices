import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { protectInvoices } from './security.js';
import { documentInvoices } from './docs.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api");
  await protectInvoices(app);
  documentInvoices(app);
  await app.listen(process.env.PORT ?? 3003, '0.0.0.0');
}
await bootstrap();
