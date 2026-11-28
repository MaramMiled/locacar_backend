import { hashPassword, verifyPassword } from "./src/utils/password.js";
import { signAccessToken, verifyAccessToken } from "./src/utils/jwt.js";
import { signRefreshToken, verifyRefreshToken } from "./src/utils/refresh-token.js";

const hash = await hashPassword("Secret123!");
console.log(hash);
console.log("correct:", await verifyPassword(hash, "Secret123!"));
console.log("wrong:", await verifyPassword(hash, "nope"));

const access = signAccessToken({ id: 1, role: "CLIENT" });
console.log(verifyAccessToken(access));

const refresh = signRefreshToken({ userId: 1, tokenId: 42 });
console.log(verifyRefreshToken(refresh));