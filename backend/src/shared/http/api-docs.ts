import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from "@nestjs/swagger";
import { parse } from "yaml";

export function configureApiDocs(app: NestFastifyApplication): void {
  const bundledContract = resolve(__dirname, "accounts.openapi.yaml");
  const contractPath = existsSync(bundledContract)
    ? bundledContract
    : resolve(__dirname, "../../../../docs/contracts/accounts.openapi.yaml");
  const contract = parse(readFileSync(contractPath, "utf8")) as OpenAPIObject;
  const listingPath = existsSync(resolve(__dirname,"listings.openapi.yaml")) ? resolve(__dirname,"listings.openapi.yaml") : resolve(__dirname,"../../../../docs/contracts/listings.openapi.yaml");
  const listings = parse(readFileSync(listingPath,"utf8")) as OpenAPIObject;
  const chatPath = existsSync(resolve(__dirname, "chat.openapi.yaml")) ? resolve(__dirname, "chat.openapi.yaml") : resolve(__dirname, "../../../../docs/contracts/chat.openapi.yaml");
  const chat = parse(readFileSync(chatPath, "utf8")) as OpenAPIObject;
  const verificationPath = resolve(__dirname, "school-verification.openapi.yaml");
  const schoolVerification = parse(readFileSync(existsSync(verificationPath) ? verificationPath
    : resolve(__dirname, "../../../../docs/contracts/school-verification.openapi.yaml"), "utf8")) as OpenAPIObject;
  const moderationPath = existsSync(resolve(__dirname, "moderation.openapi.yaml")) ? resolve(__dirname, "moderation.openapi.yaml") : resolve(__dirname, "../../../../docs/contracts/moderation.openapi.yaml");
  const moderation = parse(readFileSync(moderationPath, "utf8")) as OpenAPIObject;
  const notificationsPath = existsSync(resolve(__dirname, "notifications.openapi.yaml")) ? resolve(__dirname, "notifications.openapi.yaml") : resolve(__dirname, "../../../../docs/contracts/notifications.openapi.yaml");
  const notifications = parse(readFileSync(notificationsPath, "utf8")) as OpenAPIObject;
  const document = SwaggerModule.createDocument(app, new DocumentBuilder()
    .setTitle("StudentMart API")
    .setDescription("API đang triển khai của StudentMart. Đăng ký tạo tài khoản MEMBER, không cấp phiên đăng nhập.")
    .setVersion(contract.info.version)
    .addServer("/", "Backend đang mở trang tài liệu")
    .build());
  document.openapi = contract.openapi;
  document.security = contract.security;

  // Discover implemented routes in Nest, then enrich them with the canonical contract.
  // Planned endpoints from the contract must not appear as callable implementations.
  document.components = { ...contract.components, ...document.components,
    parameters: { ...listings.components?.parameters, ...contract.components?.parameters, ...document.components?.parameters },
    headers: { ...listings.components?.headers, ...contract.components?.headers, ...document.components?.headers },
    schemas: { ...contract.components?.schemas, ...listings.components?.schemas, ...chat.components?.schemas, ...moderation.components?.schemas, ...notifications.components?.schemas,
      ...schoolVerification.components?.schemas, ...document.components?.schemas } };
  for (const path of Object.keys(document.paths)) {
    const relativePath=path.replace(/^\/api\/v1(?=\/)/, "");
    const definition = moderation.paths[relativePath] ?? notifications.paths[relativePath] ?? (relativePath.startsWith("/conversations") ? chat.paths[relativePath] : (relativePath.startsWith("/listing") || relativePath.startsWith("/me/listing") || relativePath === "/catalog/listing-categories") ? listings.paths[relativePath] : schoolVerification.paths[relativePath] ?? contract.paths[relativePath]);
    for (const method of ["get", "post", "put", "patch", "delete", "head", "options", "trace"] as const) {
      if (document.paths[path][method] && definition?.[method]) {
        document.paths[path][method] = definition[method];
      }
    }
  }
  SwaggerModule.setup("api/docs", app, document, {
    customSiteTitle: "StudentMart API Docs",
    jsonDocumentUrl: "api/docs/openapi.json",
    yamlDocumentUrl: "api/docs/openapi.yaml",
    swaggerOptions: {
      persistAuthorization: false,
      validatorUrl: null,
      displayRequestDuration: true,
      tryItOutEnabled: true,
    },
  });
}
