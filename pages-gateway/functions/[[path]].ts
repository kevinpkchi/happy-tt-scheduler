interface GatewayEnv {
  HAPPYTT: {
    fetch(request: Request): Promise<Response>;
  };
}

export async function onRequest(context: {
  request: Request;
  env: GatewayEnv;
}): Promise<Response> {
  return context.env.HAPPYTT.fetch(context.request);
}
