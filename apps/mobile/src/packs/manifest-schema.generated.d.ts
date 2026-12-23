/** Validates a value against manifest.schema.json; the reasons of a rejection are in `errors`. */
declare const validate: {
  (value: unknown): boolean;
  errors?: { instancePath: string; message?: string }[] | null;
};
export default validate;
