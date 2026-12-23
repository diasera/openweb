import { describeAdminWrites } from "./admin-writes.suite";
import { describeEndpoints } from "./endpoints.suite";
import { ENGINES } from "./engines";
import { describePinWrites } from "./pin-writes.suite";
import { describeOnSite } from "./site";
import { describeVisitorWrites } from "./visitor-writes.suite";

// Satu berkas per versi supaya keduanya diuji berbarengan.
describeOnSite(
  ENGINES[0],
  (site) => {
    describeVisitorWrites(site);
    describePinWrites(site);
    describeAdminWrites(site);
    describeEndpoints(site);
  },
  { changing: true },
);
