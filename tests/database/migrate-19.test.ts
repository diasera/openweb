import { ENGINES } from "./engines";
import { describeMigrations } from "./migrate.suite";

// Satu berkas per versi supaya keduanya diuji berbarengan.
describeMigrations(ENGINES[1]);
