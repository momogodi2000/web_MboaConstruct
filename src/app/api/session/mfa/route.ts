import { bff } from "@/di/bff";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => bff().verifyMfa(req);
