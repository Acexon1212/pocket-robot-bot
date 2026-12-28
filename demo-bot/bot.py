# Demo-only Pocket Option auto-trader for one owner. Fixed stake, loss limit, no martingale.
import asyncio, json, os, re, threading, urllib.request
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from BinaryOptionsToolsV2.pocketoption import PocketOptionAsync

TOKEN = os.environ['TG_TOKEN']
OWNER = os.environ['TG_USER_ID'].strip()
SSID = os.environ['PO_SSID'].strip()
ASSET = os.environ.get('ASSET', 'EURUSD_otc')
STAKE = float(os.environ.get('STAKE', '1'))
LOSS_LIMIT = float(os.environ.get('LOSS_LIMIT', '5'))
MAX_TRADES = int(os.environ.get('MAX_TRADES', '20'))
DURATION = 60

if not re.search(r'"isDemo"\s*:\s*1\b', SSID):
    raise SystemExit('PO_SSID must be a DEMO line ("isDemo":1).')

client = None
running = False
day = {'date': None, 'profit': 0.0, 'trades': 0}


def tg(method, payload):
    req = urllib.request.Request(f'https://api.telegram.org/bot{TOKEN}/{method}',
                                 json.dumps(payload).encode(), {'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=40) as r:
        return json.load(r)


async def say(text):
    keys = [[{'text': 'Start', 'callback_data': 'start'}, {'text': 'Stop', 'callback_data': 'stop'}],
            [{'text': 'Balance', 'callback_data': 'balance'}]]
    try:
        await asyncio.to_thread(tg, 'sendMessage', {'chat_id': int(OWNER), 'text': text,
                                                   'reply_markup': {'inline_keyboard': keys}})
    except Exception as e:
        print('send failed', type(e).__name__)


def ema(values, n):
    out = values[0]
    for v in values[1:]:
        out += 2 / (n + 1) * (v - out)
    return out


async def direction():
    candles = await client.get_candles(ASSET, 60, 3600)
    close = [float(c['close']) for c in sorted(candles, key=lambda c: c['time'])]
    if len(close) < 30:
        return None
    trend = ema(close, 5) - ema(close, 20)
    moves = [b - a for a, b in zip(close[-15:], close[-14:])]
    total = sum(abs(m) for m in moves)
    rsi = 100 * sum(m for m in moves if m > 0) / total if total else 50
    if trend > 0 and 50 < rsi < 70:
        return 'call'
    if trend < 0 and 30 < rsi < 50:
        return 'put'
    return None


def limit_reached():
    today = datetime.now(timezone.utc).date()
    if day['date'] != today:
        day.update(date=today, profit=0.0, trades=0)
    # stop before a trade that could take the loss past the limit
    return day['profit'] - STAKE < -LOSS_LIMIT or day['trades'] >= MAX_TRADES


async def trade_loop():
    global running
    while running:
        try:
            if limit_reached():
                running = False
                await say(f"Stopped at the daily limit. Trades {day['trades']}, result {day['profit']:+.2f}")
                break
            side = await direction()
            if not side:
                await asyncio.sleep(30)
                continue
            if not running:
                break
            order = client.buy if side == 'call' else client.sell
            trade_id, _ = await order(ASSET, STAKE, DURATION)
            day['trades'] += 1
            await say(f'DEMO {side.upper()} {ASSET} ${STAKE:g}, {DURATION}s')
            result = await asyncio.wait_for(client.check_win(trade_id), DURATION + 45)
            profit = float(result.get('profit', 0))
            day['profit'] += profit
            await say(f"{str(result.get('result')).upper()} {profit:+.2f}. Today {day['profit']:+.2f}")
            await asyncio.sleep(5)
        except Exception as e:
            # never retry an order blindly: stop and let the owner check the account
            running = False
            await say(f'Stopped after an error ({type(e).__name__}). Check your demo history.')


async def handle(command):
    global running
    if command == 'stop':
        running = False
        await say('Stopping. A trade already open will still finish.')
    elif command == 'balance':
        await say(f'Demo balance: {await client.balance():.2f}')
    elif command == 'start' and not running:
        if not client.is_demo():
            return await say('This is not a demo session. Nothing started.')
        running = True
        await say(f'Started on demo: {ASSET}, ${STAKE:g} a trade, loss limit ${LOSS_LIMIT:g}.')
        asyncio.create_task(trade_loop())
    else:
        await say('Running.' if running else 'Stopped.')


class Health(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'OK')


async def main():
    global client
    server = HTTPServer(('0.0.0.0', int(os.environ.get('PORT', '10000'))), Health)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    client = PocketOptionAsync(ssid=SSID)
    await asyncio.sleep(5)
    await asyncio.to_thread(tg, 'deleteWebhook', {'drop_pending_updates': True})
    offset = 0
    while True:
        try:
            updates = (await asyncio.to_thread(tg, 'getUpdates', {'offset': offset, 'timeout': 30}))['result']
        except Exception as e:
            print('poll failed', type(e).__name__)
            await asyncio.sleep(5)
            continue
        for update in updates:
            offset = update['update_id'] + 1
            query = update.get('callback_query')
            message = update.get('message')
            source = query or message or {}
            if str(source.get('from', {}).get('id')) != OWNER:
                continue
            try:
                if query:
                    await asyncio.to_thread(tg, 'answerCallbackQuery', {'callback_query_id': query['id']})
                    await handle(query['data'])
                else:
                    await handle('status')
            except Exception as e:
                await say(f'Error: {type(e).__name__}')


asyncio.run(main())
