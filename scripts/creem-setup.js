// Creates the two paid ticket products (Extra Comfort, Extra Plus) in your CREEM test store
// and writes their ids into .env. Needs CREEM_API_KEY (creem_test_...) in .env.
import "dotenv/config";
import fs from "node:fs";
import { createProduct } from "../server/creem.js";

const products = [
  { env: "CREEM_PRODUCT_COMFORT", name: "Arctic Scout · Extra Comfort ticket", description: "Deep competitor research: up to 8 competitors with pricing pages read.", price: 500 },
  { env: "CREEM_PRODUCT_PLUS", name: "Arctic Scout · Extra Plus ticket", description: "Deep research plus strategy: gaps, positioning and a pricing plan you can launch in CREEM.", price: 1000 },
];

let env = fs.existsSync(".env") ? fs.readFileSync(".env", "utf8") : "";
for (const p of products) {
  if (process.env[p.env]) {
    console.log(`${p.env} already set (${process.env[p.env]}), skipping`);
    continue;
  }
  const res = await createProduct({
    name: p.name,
    description: p.description,
    price: p.price,
    currency: "EUR",
    billing_type: "onetime",
    tax_category: "saas",
  });
  console.log(`Created ${p.name}: ${res.id}`);
  env = env.match(new RegExp(`^${p.env}=.*$`, "m"))
    ? env.replace(new RegExp(`^${p.env}=.*$`, "m"), `${p.env}=${res.id}`)
    : env + `\n${p.env}=${res.id}`;
}
fs.writeFileSync(".env", env);
console.log("Done. Restart the server.");
