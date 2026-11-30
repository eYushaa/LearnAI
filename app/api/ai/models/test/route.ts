import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { getAllModelEndpoints, resolveEnvKeyForHost } from "@/lib/ai/config";
import { testModelEndpoint } from "@/lib/ai/client";
import { validateEndpointBaseUrl, type AIModelEndpoint } from "@/lib/ai/models-pure";

export const maxDuration = 60;

const TestByIdSchema = z.object({
  id: z.string().trim().min(1),
});

const TestCustomSchema = z.object({
  baseUrl: z.string().trim().min(1).max(300),
  model: z.string().trim().min(1).max(120),
  apiKey: z.string().trim().max(300).optional(),
});

const BodySchema = z.union([TestByIdSchema, TestCustomSchema]);

export const POST = route("ai.models.test", async (req) => {
  await getDb();
  const body = await parseBody(req, BodySchema);
  const { userModels, envModels } = await getAllModelEndpoints();

  let target: AIModelEndpoint | undefined;
  if ("id" in body) {
    target = [...userModels, ...envModels].find((m) => m.id === body.id);
    if (!target) throw new ApiError("NOT_FOUND", "Model endpoint not found.");
  } else {
    const check = validateEndpointBaseUrl(body.baseUrl);
    if (!check.ok) throw new ApiError("VALIDATION_ERROR", check.error);
    const key = body.apiKey?.trim() || resolveEnvKeyForHost(check.host, envModels);
    target = {
      id: "test",
      label: `${check.host} · ${body.model}`,
      baseUrl: check.url,
      apiKey: key,
      model: body.model,
      enabled: true,
      source: "user",
    };
  }

  const result = await testModelEndpoint(target);
  return ok(result);
});
