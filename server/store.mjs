import webpush from "web-push";
export function createStore(env = process.env, transport = fetch) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if (!url || !token) throw Error("Set up the reminder database in Vercel.");
  async function command(...args) {
    const response = await transport(url, {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    if (!response.ok) throw Error("Reminder database unavailable.");
    const data = await response.json();
    if (data.error) throw Error("Reminder database command failed.");
    return data.result;
  }
  const devices = "paani:devices",
    stateKey = "paani:state";
  return {
    async keys() {
      const name = "paani:vapid";
      let keys = await command("GET", name);
      if (!keys) {
        await command(
          "SET",
          name,
          JSON.stringify(webpush.generateVAPIDKeys()),
          "NX",
        );
        keys = await command("GET", name);
      }
      return JSON.parse(keys);
    },
    async subscribe(id, sub, state) {
      await command(
        "EVAL",
        "redis.call('HSET',KEYS[1],ARGV[1],ARGV[2]);return redis.call('HSET',KEYS[2],ARGV[1],ARGV[3])",
        2,
        devices,
        stateKey,
        id,
        JSON.stringify(sub),
        JSON.stringify(state),
      );
    },
    async update(id, state) {
      return command(
        "EVAL",
        "if redis.call('HEXISTS',KEYS[1],ARGV[1])==0 then return 0 end;redis.call('HSET',KEYS[2],ARGV[1],ARGV[2]);return 1",
        2,
        devices,
        stateKey,
        id,
        JSON.stringify(state),
      );
    },
    async remove(id, expected) {
      await command(
        "EVAL",
        "if ARGV[2]=='' or redis.call('HGET',KEYS[1],ARGV[1])==ARGV[2] then redis.call('HDEL',KEYS[1],ARGV[1]);redis.call('HDEL',KEYS[2],ARGV[1]) end;return 1",
        2,
        devices,
        stateKey,
        id,
        expected ? JSON.stringify(expected) : "",
      );
    },
    async ids() {
      return command("HKEYS", devices);
    },
    async read(id) {
      const pair = await command(
        "EVAL",
        "return {redis.call('HGET',KEYS[1],ARGV[1]),redis.call('HGET',KEYS[2],ARGV[1])}",
        2,
        devices,
        stateKey,
        id,
      );
      return pair[0] && pair[1]
        ? { sub: JSON.parse(pair[0]), state: JSON.parse(pair[1]) }
        : null;
    },
    async claim(id, slot) {
      return command(
        "SET",
        "paani:slot:" + id + ":" + slot,
        "1",
        "NX",
        "EX",
        86400,
      );
    },
    async release(id, slot) {
      await command("DEL", "paani:slot:" + id + ":" + slot);
    },
  };
}
