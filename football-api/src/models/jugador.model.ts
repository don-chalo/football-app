import { Schema, model, type Document } from "mongoose";
import { POSICIONES, type Posicion, type PosicionJugador } from "../domain/types";

export interface JugadorDoc extends Document {
  nombre: string;
  nombreKey: string;
  posiciones: PosicionJugador[];
}

const posicionSchema = new Schema<PosicionJugador>(
  {
    posicion: { type: String, required: true, enum: POSICIONES as unknown as Posicion[] },
    evaluacion: { type: Number, required: true, min: 1, max: 10, validate: { validator: Number.isInteger, message: "evaluacion debe ser entera" } },
  },
  { _id: false },
);

const jugadorSchema = new Schema<JugadorDoc>(
  {
    nombre: { type: String, required: true, trim: true },
    nombreKey: { type: String, required: true, unique: true, index: true },
    posiciones: { type: [posicionSchema], default: [] },
  },
  { timestamps: true },
);

export const JugadorModel = model<JugadorDoc>("Jugador", jugadorSchema);
