import { env } from "../config/env.js";

/* ---------- small helpers to avoid repetition ---------- */
const json = (schema) => ({ "application/json": { schema } });
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const ok = (description, schema) => ({ description, ...(schema && { content: json(schema) }) });
const dataOf = (schema) => ({ type: "object", properties: { data: schema } });
const listOf = (name) => dataOf({ type: "array", items: ref(name) });

const ERRORS = {
  400: "BadRequest",
  401: "Unauthorized",
  403: "Forbidden",
  404: "NotFound",
  409: "Conflict",
  429: "TooManyRequests",
};

const bearer = [{ bearerAuth: [] }];
const cookie = [{ refreshCookie: [] }];

const idParam = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } };
const query = (name, schema, description) => ({
  name,
  in: "query",
  required: false,
  schema,
  ...(description && { description }),
});

function op({ tag, summary, description, security = bearer, params, body, success, errors = [] }) {
  return {
    tags: [tag],
    summary,
    ...(description && { description }),
    ...(security && { security }),
    ...(params && { parameters: params }),
    ...(body && { requestBody: { required: true, content: json(body) } }),
    responses: {
      ...success,
      ...Object.fromEntries(
        errors.map((code) => [code, { $ref: `#/components/responses/${ERRORS[code]}` }])
      ),
    },
  };
}

// PATCH body = same fields as the full body, but all optional (at least one)
const patchOf = (schema) => {
  const { required, ...rest } = schema;
  return { ...rest, minProperties: 1 };
};

/* ---------- enums and reusable fragments ---------- */
const roles = ["ADMIN", "AGENT", "CLIENT"];
const categories = ["ECONOMY", "COMPACT", "SUV", "LUXURY"];
const statuses = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"];
const dateTime = { type: "string", format: "date-time" };
const day = (example) => ({ type: "string", format: "date", example });
const money = {
  type: "string",
  example: "200.00",
  description: "Decimal value, serialized as a string to avoid precision loss",
};

/* ---------- schemas ---------- */
const schemas = {
  Error: {
    type: "object",
    properties: {
      error: {
        type: "object",
        properties: {
          message: { type: "string", example: "Validation failed" },
          details: {
            type: "array",
            items: {
              type: "object",
              properties: { path: { type: "string" }, message: { type: "string" } },
            },
          },
        },
      },
    },
  },

  User: {
    type: "object",
    properties: {
      id: { type: "integer", example: 1 },
      name: { type: "string", example: "Sara" },
      email: { type: "string", format: "email", example: "sara@test.com" },
      role: { type: "string", enum: roles },
      createdAt: dateTime,
      updatedAt: dateTime,
    },
  },
  RegisterInput: {
    type: "object",
    required: ["name", "email", "password"],
    description: "Any extra field, such as `role`, is ignored: a public registration is always CLIENT.",
    properties: {
      name: { type: "string", minLength: 2, maxLength: 100, example: "Sara" },
      email: { type: "string", format: "email", example: "sara@test.com" },
      password: { type: "string", format: "password", minLength: 8, example: "Secret123!" },
    },
  },
  LoginInput: {
    type: "object",
    required: ["email", "password"],
    properties: {
      email: { type: "string", format: "email", example: "sara@test.com" },
      password: { type: "string", format: "password", example: "Secret123!" },
    },
  },

  Agency: {
    type: "object",
    properties: {
      id: { type: "integer", example: 1 },
      name: { type: "string", example: "LocaCar Tunis" },
      address: { type: "string", example: "12 Avenue Habib Bourguiba" },
      city: { type: "string", example: "Tunis" },
      phone: { type: "string", example: "+216 71 000 000" },
      email: { type: "string", format: "email", example: "tunis@locacar.com" },
    },
  },
  AgencyInput: {
    type: "object",
    required: ["name", "address", "city", "phone", "email"],
    properties: {
      name: { type: "string", minLength: 2, maxLength: 100 },
      address: { type: "string", minLength: 3, maxLength: 255 },
      city: { type: "string", minLength: 2, maxLength: 100 },
      phone: { type: "string", example: "+216 71 000 000" },
      email: { type: "string", format: "email" },
    },
  },

  Vehicle: {
    type: "object",
    properties: {
      id: { type: "integer", example: 1 },
      brand: { type: "string", example: "Toyota" },
      model: { type: "string", example: "Yaris" },
      licensePlate: { type: "string", example: "111 TUN 1" },
      category: { type: "string", enum: categories },
      dailyPrice: { ...money, example: "40.00" },
      year: { type: "integer", example: 2022 },
      isAvailable: { type: "boolean" },
      agencyId: { type: "integer" },
    },
  },
  VehicleDetail: {
    allOf: [ref("Vehicle"), { type: "object", properties: { agency: ref("Agency") } }],
  },
  VehicleInput: {
    type: "object",
    required: ["brand", "model", "licensePlate", "category", "dailyPrice", "year", "agencyId"],
    properties: {
      brand: { type: "string", example: "Toyota" },
      model: { type: "string", example: "Yaris" },
      licensePlate: { type: "string", description: "Must be unique. Stored in upper case.", example: "111 TUN 1" },
      category: { type: "string", enum: categories },
      dailyPrice: { type: "number", minimum: 0, exclusiveMinimum: true, example: 40 },
      year: { type: "integer", minimum: 1990, example: 2022 },
      isAvailable: { type: "boolean", default: true },
      agencyId: { type: "integer", minimum: 1 },
    },
  },
  Pagination: {
    type: "object",
    properties: {
      page: { type: "integer", example: 1 },
      limit: { type: "integer", example: 10 },
      total: { type: "integer", example: 25 },
      totalPages: { type: "integer", example: 3 },
    },
  },
  VehiclePage: {
    type: "object",
    properties: { data: { type: "array", items: ref("Vehicle") }, pagination: ref("Pagination") },
  },

  Customer: {
    type: "object",
    properties: {
      id: { type: "integer" },
      firstName: { type: "string", example: "Sara" },
      lastName: { type: "string", example: "Ben Ali" },
      email: { type: "string", format: "email" },
      phone: { type: "string" },
      drivingLicense: { type: "string", example: "LIC-SARA-001" },
      createdAt: dateTime,
      userId: { type: "integer" },
    },
  },
  CustomerInput: {
    type: "object",
    required: ["firstName", "lastName", "email", "phone", "drivingLicense"],
    properties: {
      firstName: { type: "string", minLength: 2, maxLength: 50 },
      lastName: { type: "string", minLength: 2, maxLength: 50 },
      email: { type: "string", format: "email", description: "Must be unique" },
      phone: { type: "string" },
      drivingLicense: { type: "string", description: "Must be unique. Stored in upper case." },
    },
  },
  CustomerCreateInput: {
    allOf: [
      ref("CustomerInput"),
      {
        type: "object",
        properties: {
          userId: {
            type: "integer",
            description:
              "Required for ADMIN (the CLIENT account that owns the profile). Ignored for CLIENT: the owner is always the authenticated user.",
          },
        },
      },
    ],
  },

  Reservation: {
    type: "object",
    properties: {
      id: { type: "integer" },
      startDate: dateTime,
      endDate: dateTime,
      totalPrice: money,
      status: { type: "string", enum: statuses },
      createdAt: dateTime,
      customerId: { type: "integer" },
      vehicleId: { type: "integer" },
      vehicle: ref("Vehicle"),
      customer: {
        type: "object",
        properties: {
          id: { type: "integer" },
          firstName: { type: "string" },
          lastName: { type: "string" },
        },
      },
    },
  },
  ReservationInput: {
    type: "object",
    required: ["vehicleId", "startDate", "endDate"],
    properties: {
      vehicleId: { type: "integer", minimum: 1 },
      startDate: { ...day("2026-12-10"), description: "First day of the rental" },
      endDate: {
        ...day("2026-12-15"),
        description: "Return day. Must be after startDate. This day is not billed.",
      },
      customerId: {
        type: "integer",
        description:
          "Required for ADMIN and AGENT (they book on behalf of a customer). A CLIENT may omit it or send their own id; any other id returns 403.",
      },
    },
  },

  GeneralStats: {
    type: "object",
    properties: {
      totalVehicles: { type: "integer" },
      availableVehicles: { type: "integer" },
      totalCustomers: { type: "integer" },
      totalReservations: { type: "integer" },
      ongoingReservations: {
        type: "integer",
        description: "CONFIRMED reservations whose period includes today",
      },
    },
  },
  ReservationStats: {
    type: "object",
    properties: {
      year: { type: "integer", example: 2026 },
      totalReservations: { type: "integer" },
      byStatus: {
        type: "object",
        properties: {
          PENDING: { type: "integer" },
          CONFIRMED: { type: "integer" },
          CANCELLED: { type: "integer" },
          COMPLETED: { type: "integer" },
        },
      },
      revenue: { type: "number", description: "Sum of COMPLETED reservations only", example: 1250.5 },
      averageDurationDays: { type: "number", description: "Cancelled reservations excluded", example: 4.5 },
      mostReservedVehicle: {
        type: "object",
        nullable: true,
        properties: {
          id: { type: "integer" },
          brand: { type: "string" },
          model: { type: "string" },
          licensePlate: { type: "string" },
          reservations: { type: "integer" },
        },
      },
    },
  },
};

/* ---------- endpoints ---------- */
const reservationAction = (summary, description) =>
  op({
    tag: "Reservations",
    summary,
    description,
    params: [idParam],
    success: { 200: ok("Updated reservation", dataOf(ref("Reservation"))) },
    errors: [400, 401, 403, 404, 409],
  });

const paths = {
  "/api/health": {
    get: op({
      tag: "System",
      summary: "API availability",
      security: null,
      success: {
        200: ok("The API is running", {
          type: "object",
          properties: { status: { type: "string", example: "ok" } },
        }),
      },
    }),
  },

  /* --- Authentication --- */
  "/api/auth/register": {
    post: op({
      tag: "Authentication",
      summary: "Register a new client",
      description: "Creates a user account with the role CLIENT. The role cannot be chosen.",
      security: null,
      body: ref("RegisterInput"),
      success: { 201: ok("Account created", { type: "object", properties: { user: ref("User") } }) },
      errors: [400, 409],
    }),
  },
  "/api/auth/login": {
    post: op({
      tag: "Authentication",
      summary: "Log in",
      description:
        "Returns a 15-minute access token and sets the refresh token in an HttpOnly cookie. Rate limited: 5 failed attempts per 15 minutes.",
      security: null,
      body: ref("LoginInput"),
      success: {
        200: {
          description: "Logged in",
          headers: {
            "Set-Cookie": {
              description: "HttpOnly refresh token cookie (`refreshToken`), valid 7 days",
              schema: { type: "string" },
            },
          },
          content: json({
            type: "object",
            properties: { accessToken: { type: "string" }, user: ref("User") },
          }),
        },
      },
      errors: [400, 401, 429],
    }),
  },
  "/api/auth/refresh": {
    post: op({
      tag: "Authentication",
      summary: "Renew the access token",
      description:
        "Reads the refresh token from the cookie, revokes that session and issues a new one (rotation).",
      security: cookie,
      success: {
        200: ok("New access token (and a new refresh cookie)", {
          type: "object",
          properties: { accessToken: { type: "string" } },
        }),
      },
      errors: [401],
    }),
  },
  "/api/auth/logout": {
    post: op({
      tag: "Authentication",
      summary: "Log out of the current session",
      description: "Revokes the session of the refresh cookie and deletes the cookie.",
      security: cookie,
      success: { 204: ok("Logged out") },
    }),
  },
  "/api/auth/logout-all": {
    post: op({
      tag: "Authentication",
      summary: "Revoke all sessions of the user",
      success: { 204: ok("All sessions revoked") },
      errors: [401],
    }),
  },
  "/api/auth/me": {
    get: op({
      tag: "Authentication",
      summary: "Current user",
      success: { 200: ok("The authenticated user", { type: "object", properties: { user: ref("User") } }) },
      errors: [401],
    }),
  },

  /* --- Agencies --- */
  "/api/agencies": {
    get: op({
      tag: "Agencies",
      summary: "List agencies",
      description: "Roles: ADMIN, AGENT, CLIENT.",
      params: [query("city", { type: "string" }, "Exact city name")],
      success: { 200: ok("List of agencies", listOf("Agency")) },
      errors: [400, 401],
    }),
    post: op({
      tag: "Agencies",
      summary: "Create an agency",
      description: "Roles: ADMIN.",
      body: ref("AgencyInput"),
      success: { 201: ok("Agency created", dataOf(ref("Agency"))) },
      errors: [400, 401, 403],
    }),
  },
  "/api/agencies/{id}": {
    get: op({
      tag: "Agencies",
      summary: "Get an agency",
      description: "Roles: ADMIN, AGENT, CLIENT.",
      params: [idParam],
      success: { 200: ok("The agency", dataOf(ref("Agency"))) },
      errors: [400, 401, 404],
    }),
    put: op({
      tag: "Agencies",
      summary: "Replace an agency",
      description: "Roles: ADMIN. All fields are required.",
      params: [idParam],
      body: ref("AgencyInput"),
      success: { 200: ok("Updated agency", dataOf(ref("Agency"))) },
      errors: [400, 401, 403, 404],
    }),
    patch: op({
      tag: "Agencies",
      summary: "Partially update an agency",
      description: "Roles: ADMIN. At least one field.",
      params: [idParam],
      body: patchOf(schemas.AgencyInput),
      success: { 200: ok("Updated agency", dataOf(ref("Agency"))) },
      errors: [400, 401, 403, 404],
    }),
    delete: op({
      tag: "Agencies",
      summary: "Delete an agency",
      description: "Roles: ADMIN. Refused (409) while the agency still has vehicles.",
      params: [idParam],
      success: { 204: ok("Deleted") },
      errors: [400, 401, 403, 404, 409],
    }),
  },

  /* --- Vehicles --- */
  "/api/vehicles": {
    get: op({
      tag: "Vehicles",
      summary: "List vehicles (filters, sorting, pagination)",
      description: "Roles: any authenticated user.",
      params: [
        query("brand", { type: "string" }, "Brand contains this text"),
        query("category", { type: "string", enum: categories }),
        query("maxPrice", { type: "number" }, "Maximum daily price"),
        query("available", { type: "boolean" }, "Filter on the isAvailable flag"),
        query("sortBy", { type: "string", enum: ["brand", "dailyPrice", "year"], default: "brand" }),
        query("order", { type: "string", enum: ["asc", "desc"], default: "asc" }),
        query("page", { type: "integer", minimum: 1, default: 1 }),
        query("limit", { type: "integer", minimum: 1, maximum: 100, default: 10 }),
      ],
      success: { 200: ok("A page of vehicles", ref("VehiclePage")) },
      errors: [400, 401],
    }),
    post: op({
      tag: "Vehicles",
      summary: "Create a vehicle",
      description: "Roles: ADMIN, AGENT. The license plate must be unique (409 otherwise).",
      body: ref("VehicleInput"),
      success: { 201: ok("Vehicle created", dataOf(ref("Vehicle"))) },
      errors: [400, 401, 403, 404, 409],
    }),
  },
  "/api/vehicles/{id}": {
    get: op({
      tag: "Vehicles",
      summary: "Get a vehicle with its agency",
      params: [idParam],
      success: { 200: ok("The vehicle", dataOf(ref("VehicleDetail"))) },
      errors: [400, 401, 404],
    }),
    put: op({
      tag: "Vehicles",
      summary: "Replace a vehicle",
      description: "Roles: ADMIN, AGENT.",
      params: [idParam],
      body: ref("VehicleInput"),
      success: { 200: ok("Updated vehicle", dataOf(ref("Vehicle"))) },
      errors: [400, 401, 403, 404, 409],
    }),
    patch: op({
      tag: "Vehicles",
      summary: "Partially update a vehicle",
      description: "Roles: ADMIN, AGENT.",
      params: [idParam],
      body: patchOf(schemas.VehicleInput),
      success: { 200: ok("Updated vehicle", dataOf(ref("Vehicle"))) },
      errors: [400, 401, 403, 404, 409],
    }),
    delete: op({
      tag: "Vehicles",
      summary: "Delete a vehicle",
      description: "Roles: ADMIN. Refused (409) if the vehicle has an active reservation.",
      params: [idParam],
      success: { 204: ok("Deleted") },
      errors: [400, 401, 403, 404, 409],
    }),
  },

  /* --- Customers --- */
  "/api/customers": {
    get: op({
      tag: "Customers",
      summary: "List customers",
      description: "Roles: ADMIN, AGENT.",
      success: { 200: ok("List of customers", listOf("Customer")) },
      errors: [401, 403],
    }),
    post: op({
      tag: "Customers",
      summary: "Create a customer profile",
      description:
        "Roles: ADMIN (must give userId), CLIENT (own account). One profile per user. Email and driving license must be unique.",
      body: ref("CustomerCreateInput"),
      success: { 201: ok("Profile created", dataOf(ref("Customer"))) },
      errors: [400, 401, 403, 404, 409],
    }),
  },
  "/api/customers/me": {
    get: op({
      tag: "Customers",
      summary: "My customer profile",
      description: "Roles: CLIENT.",
      success: { 200: ok("The profile", dataOf(ref("Customer"))) },
      errors: [401, 403, 404],
    }),
  },
  "/api/customers/{id}": {
    get: op({
      tag: "Customers",
      summary: "Get a customer profile",
      description: "Roles: ADMIN, AGENT (any); CLIENT (own profile only, otherwise 403).",
      params: [idParam],
      success: { 200: ok("The profile", dataOf(ref("Customer"))) },
      errors: [400, 401, 403, 404],
    }),
    put: op({
      tag: "Customers",
      summary: "Replace a customer profile",
      description: "Roles: ADMIN (any); CLIENT (own profile only).",
      params: [idParam],
      body: ref("CustomerInput"),
      success: { 200: ok("Updated profile", dataOf(ref("Customer"))) },
      errors: [400, 401, 403, 404, 409],
    }),
    patch: op({
      tag: "Customers",
      summary: "Partially update a customer profile",
      description: "Roles: ADMIN (any); CLIENT (own profile only).",
      params: [idParam],
      body: patchOf(schemas.CustomerInput),
      success: { 200: ok("Updated profile", dataOf(ref("Customer"))) },
      errors: [400, 401, 403, 404, 409],
    }),
    delete: op({
      tag: "Customers",
      summary: "Delete a customer profile",
      description: "Roles: ADMIN. Refused (409) if the customer has active reservations.",
      params: [idParam],
      success: { 204: ok("Deleted") },
      errors: [400, 401, 403, 404, 409],
    }),
  },

  /* --- Reservations --- */
  "/api/reservations": {
    get: op({
      tag: "Reservations",
      summary: "List reservations",
      description: "A CLIENT only sees their own reservations. ADMIN and AGENT see all of them.",
      params: [
        query("customerId", { type: "integer" }),
        query("vehicleId", { type: "integer" }),
        query("status", { type: "string", enum: statuses }),
      ],
      success: { 200: ok("List of reservations", listOf("Reservation")) },
      errors: [400, 401],
    }),
    post: op({
      tag: "Reservations",
      summary: "Create a reservation",
      description: [
        "Creates a PENDING reservation after these checks: customer and vehicle exist, startDate < endDate, vehicle available, no overlap with an active (PENDING or CONFIRMED) reservation.",
        "",
        "**Billing:** days = endDate − startDate (the end day is not billed); totalPrice = days × dailyPrice.",
        "",
        "**Overlap:** periods are half-open [start, end), so a rental may start the day another one ends.",
        "",
        "The check and the insert run in one transaction with the vehicle row locked, so two simultaneous requests can never double-book a vehicle.",
      ].join("\n"),
      body: ref("ReservationInput"),
      success: { 201: ok("Reservation created", dataOf(ref("Reservation"))) },
      errors: [400, 401, 403, 404, 409],
    }),
  },
  "/api/reservations/recent": {
    get: op({
      tag: "Reservations",
      summary: "Most recent reservations",
      description: "Sorted by creation date, newest first. A CLIENT only sees their own.",
      params: [query("limit", { type: "integer", minimum: 1, maximum: 50, default: 5 })],
      success: { 200: ok("Recent reservations", listOf("Reservation")) },
      errors: [400, 401],
    }),
  },
  "/api/reservations/{id}": {
    get: op({
      tag: "Reservations",
      summary: "Get a reservation",
      description: "A CLIENT can only read their own reservations (403 otherwise).",
      params: [idParam],
      success: { 200: ok("The reservation", dataOf(ref("Reservation"))) },
      errors: [400, 401, 403, 404],
    }),
  },
  "/api/reservations/{id}/cancel": {
    patch: reservationAction(
      "Cancel a reservation",
      "Allowed from PENDING or CONFIRMED. Roles: ADMIN, AGENT (any); CLIENT (own only). 409 if the status does not allow it."
    ),
  },
  "/api/reservations/{id}/confirm": {
    patch: reservationAction(
      "Confirm a reservation",
      "Allowed from PENDING. Roles: ADMIN, AGENT. Re-checks vehicle availability and overlaps (409 if no longer possible)."
    ),
  },
  "/api/reservations/{id}/complete": {
    patch: reservationAction(
      "Complete a reservation",
      "Allowed from CONFIRMED. Roles: ADMIN, AGENT."
    ),
  },

  /* --- Statistics --- */
  "/api/statistics/general": {
    get: op({
      tag: "Statistics",
      summary: "General statistics",
      description: "Roles: ADMIN.",
      success: { 200: ok("General statistics", dataOf(ref("GeneralStats"))) },
      errors: [401, 403],
    }),
  },
  "/api/statistics/reservations": {
    get: op({
      tag: "Statistics",
      summary: "Reservation statistics for a year",
      description: "Roles: ADMIN. Reservations are attached to the year of their startDate.",
      params: [query("year", { type: "integer", example: 2026 }, "Defaults to the current year")],
      success: { 200: ok("Reservation statistics", dataOf(ref("ReservationStats"))) },
      errors: [400, 401, 403],
    }),
  },
};

/* ---------- final document ---------- */
const errorResponse = (description) => ({ description, content: json(ref("Error")) });

export const openapiSpec = {
  openapi: "3.0.3",
  info: {
    title: "LocaCar API",
    version: "1.0.0",
    description:
      "REST API for a vehicle rental agency: authentication, agencies, vehicles, customers, reservations and statistics.\n\n" +
      "**Authentication:** call `POST /api/auth/login`, copy the `accessToken`, click **Authorize** and paste it. Access tokens last 15 minutes.",
  },
  servers: [{ url: `http://localhost:${env.port}`, description: "Local development" }],
  tags: [
    { name: "System" },
    { name: "Authentication" },
    { name: "Agencies" },
    { name: "Vehicles" },
    { name: "Customers" },
    { name: "Reservations" },
    { name: "Statistics" },
  ],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      refreshCookie: { type: "apiKey", in: "cookie", name: "refreshToken" },
    },
    schemas,
    responses: {
      BadRequest: errorResponse("Invalid data (body, params or query)"),
      Unauthorized: errorResponse("Missing, invalid or expired token"),
      Forbidden: errorResponse("The role or ownership does not allow this action"),
      NotFound: errorResponse("Resource not found"),
      Conflict: errorResponse("Conflict with the current state (duplicate, overlap, active reservation, wrong status...)"),
      TooManyRequests: errorResponse("Too many login attempts"),
    },
  },
};