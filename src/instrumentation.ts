// Next.js runs register() once when the server starts. Validating env here makes a
// missing variable stop the server immediately instead of failing on the first request.
import { getEnv } from "@/config/env";

export function register() {
  getEnv();
}
