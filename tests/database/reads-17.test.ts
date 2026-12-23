import { describeAdminReads } from "./admin-reads.suite";
import { ENGINES } from "./engines";
import { describePublicReads } from "./public-reads.suite";
import { describeRules } from "./rules.suite";
import { describeOnSite } from "./site";

// Satu berkas per versi supaya keduanya diuji berbarengan.
describeOnSite(ENGINES[0], (site) => {
  describePublicReads();
  describeAdminReads();
  describeRules(site);
});
