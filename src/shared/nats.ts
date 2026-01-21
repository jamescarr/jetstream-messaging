import {
  connect,
  NatsConnection,
  JetStreamManager,
  JetStreamClient,
  StringCodec,
  AckPolicy,
  DeliverPolicy,
  RetentionPolicy,
  StorageType,
} from "nats";

const sc = StringCodec();

export interface NatsConfig {
  servers: string[];
}

export async function createNatsConnection(
  config: NatsConfig
): Promise<NatsConnection> {
  const nc = await connect({ servers: config.servers });
  console.log(`Connected to NATS at ${nc.getServer()}`);
  return nc;
}

export async function setupJetStream(nc: NatsConnection): Promise<{
  jsm: JetStreamManager;
  js: JetStreamClient;
}> {
  const jsm = await nc.jetstreamManager();
  const js = nc.jetstream();
  return { jsm, js };
}

export async function ensureStream(
  jsm: JetStreamManager,
  streamName: string,
  subjects: string[]
): Promise<void> {
  try {
    await jsm.streams.info(streamName);
    console.log(`Stream "${streamName}" already exists`);
  } catch {
    await jsm.streams.add({
      name: streamName,
      subjects,
      retention: RetentionPolicy.Limits,
      max_bytes: 1024 * 1024 * 100, // 100MB
      max_age: 7 * 24 * 60 * 60 * 1_000_000_000, // 7 days in nanoseconds
      storage: StorageType.File,
      num_replicas: 1,
    });
    console.log(`Created stream "${streamName}" with subjects: ${subjects.join(", ")}`);
  }
}

export async function ensureConsumer(
  jsm: JetStreamManager,
  streamName: string,
  consumerName: string,
  filterSubject: string
): Promise<void> {
  try {
    await jsm.consumers.info(streamName, consumerName);
    console.log(`Consumer "${consumerName}" already exists on stream "${streamName}"`);
  } catch {
    await jsm.consumers.add(streamName, {
      durable_name: consumerName,
      ack_policy: AckPolicy.Explicit,
      deliver_policy: DeliverPolicy.All,
      filter_subject: filterSubject,
    });
    console.log(`Created consumer "${consumerName}" on stream "${streamName}"`);
  }
}

export function encode<T>(data: T): Uint8Array {
  return sc.encode(JSON.stringify(data));
}

export function decode<T>(data: Uint8Array): T {
  return JSON.parse(sc.decode(data)) as T;
}

export { StringCodec };

