import fastify from "fastify";

import { sequelize } from "./src/config/database";

import { clienteRouter } from "./src/routes/cliente.router";
import { documentClients } from "./src/docs";

const PORT = Number(process.env.PORT) || 3001;
const app = fastify({
    logger: true,
    bodyLimit: 128 * 1024
});

const iniciar = async () =>{
  try{
    await documentClients(app);
    app.register(clienteRouter, {prefix:"/api"});
    await sequelize.authenticate();
    await sequelize.sync();
    await sequelize.query("ALTER TABLE clientes ADD COLUMN IF NOT EXISTS correo VARCHAR(255)");
    await sequelize.query("CREATE UNIQUE INDEX IF NOT EXISTS clientes_correo_unico ON clientes (correo)");
    
    await app.listen({
        port: PORT,
        host:"0.0.0.0"
    });
    console.log("Microservicio cliente ejecutando el puero " + PORT)
  } catch (error) {
      app.log.error(error);
      process.exit(1);
  }
}

iniciar();
