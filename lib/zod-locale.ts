import { z } from "zod";

// Zod's built-in messages ("Invalid email address", "Too small: ...") are
// English. The UI is Brazilian Portuguese, so default every schema without a
// custom message to the pt-BR locale. Imported once from the client providers.
z.config(z.locales.ptBR());
