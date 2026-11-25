/**
 * All seat-hold scripts are atomic in Redis. Seat keys are checked before any
 * write, so a multi-seat request can never leave a partial hold.
 */
export const acquireHoldScript = `
local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local expiresAt = nowMs + tonumber(ARGV[6]) * 1000
local seatIds = cjson.decode(ARGV[4])

for i = 1, #seatIds do
  local key = ARGV[9] .. ARGV[3] .. ':' .. seatIds[i]
  if redis.call('EXISTS', key) == 1 then
    return {0, seatIds[i]}
  end
end

redis.call(
  'HSET',
  KEYS[1],
  'holdId', ARGV[1],
  'userId', ARGV[2],
  'eventId', ARGV[3],
  'seatIds', ARGV[4],
  'seatCount', ARGV[5],
  'createdAt', tostring(nowMs),
  'expiresAt', tostring(expiresAt)
)
redis.call('EXPIRE', KEYS[1], ARGV[6])

for i = 1, #seatIds do
  local key = ARGV[9] .. ARGV[3] .. ':' .. seatIds[i]
  redis.call('SET', key, ARGV[1], 'EX', ARGV[6])
end

redis.call('ZADD', KEYS[2], expiresAt, ARGV[1])
redis.call('SET', KEYS[3], ARGV[8], 'EX', ARGV[7])

local version = redis.call('INCR', KEYS[4])
redis.call('EXPIRE', KEYS[4], 86400)

return {1, tostring(expiresAt), tostring(nowMs), tostring(version)}
`;

/**
 * Checkout extension is owner-checked and only succeeds while every seat token
 * still belongs to this hold. This prevents a stale hold record from extending
 * seats that have since been released or re-held.
 */
export const extendHoldScript = `
if redis.call('EXISTS', KEYS[1]) == 0 then
  return {0}
end

local owner = redis.call('HGET', KEYS[1], 'userId')
if owner ~= ARGV[2] then
  return {-1}
end

local seatIds = cjson.decode(redis.call('HGET', KEYS[1], 'seatIds'))
for i = 1, #seatIds do
  local key = ARGV[4] .. redis.call('HGET', KEYS[1], 'eventId') .. ':' .. seatIds[i]
  if redis.call('GET', key) ~= ARGV[1] then
    return {-2, seatIds[i]}
  end
end

local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
local expiresAt = nowMs + tonumber(ARGV[3]) * 1000

redis.call('HSET', KEYS[1], 'expiresAt', tostring(expiresAt))
redis.call('EXPIRE', KEYS[1], ARGV[3])

for i = 1, #seatIds do
  local key = ARGV[4] .. redis.call('HGET', KEYS[1], 'eventId') .. ':' .. seatIds[i]
  redis.call('EXPIRE', key, ARGV[3])
end

redis.call('ZADD', KEYS[2], expiresAt, ARGV[1])
redis.call('EXPIRE', KEYS[3], tonumber(ARGV[3]) + 60)

return {1, tostring(expiresAt), tostring(nowMs)}
`;

export const releaseHoldScript = `
if redis.call('EXISTS', KEYS[1]) == 0 then
  return {0}
end

local owner = redis.call('HGET', KEYS[1], 'userId')
if owner ~= ARGV[2] then
  return {-1}
end

local eventId = redis.call('HGET', KEYS[1], 'eventId')
local seatIdsJson = redis.call('HGET', KEYS[1], 'seatIds')
local expiresAt = redis.call('HGET', KEYS[1], 'expiresAt')
local seatIds = cjson.decode(seatIdsJson)

for i = 1, #seatIds do
  local key = ARGV[3] .. eventId .. ':' .. seatIds[i]
  if redis.call('GET', key) == ARGV[1] then
    redis.call('DEL', key)
  end
end

redis.call('DEL', KEYS[1], KEYS[2])
redis.call('ZREM', KEYS[3], ARGV[1])

local versionKey = ARGV[4] .. eventId
local version = redis.call('INCR', versionKey)
redis.call('EXPIRE', versionKey, 86400)

return {1, eventId, seatIdsJson, tostring(version), expiresAt or ''}
`;

export const sweepExpiredHoldScript = `
local score = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not score then
  return {}
end

local now = redis.call('TIME')
local nowMs = tonumber(now[1]) * 1000 + math.floor(tonumber(now[2]) / 1000)
if tonumber(score) > nowMs then
  return {}
end

redis.call('ZREM', KEYS[1], ARGV[1])

local data = redis.call('GET', KEYS[3])
if not data then
  redis.call('DEL', KEYS[2])
  return {}
end

local parsed = cjson.decode(data)
local eventId = parsed.eventId
local seatIds = parsed.seatIds

for i = 1, #seatIds do
  local key = ARGV[2] .. eventId .. ':' .. seatIds[i]
  if redis.call('GET', key) == ARGV[1] then
    redis.call('DEL', key)
  end
end

redis.call('DEL', KEYS[2], KEYS[3])

local versionKey = ARGV[3] .. eventId
local version = redis.call('INCR', versionKey)
redis.call('EXPIRE', versionKey, 86400)

return {eventId, cjson.encode(seatIds), tostring(version)}
`;
