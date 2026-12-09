import express from 'express';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(dir, 'public')));

app.get('/api/catalog', async (req, res) => {
  try {
    const text = await readFile(path.join(dir, 'catalog.json'), 'utf8');
    res.json(JSON.parse(text));
  } catch (err) {
    console.error('catalog.json:', err.message);
    res.status(500).json({ error: 'catalog unavailable' });
  }
});

app.post('/api/orders', async (req, res) => {
  const { name, phone, apartmentId, floor, unitNumber, areaSqm, priceUsd } = req.body || {};
  if (!name || !phone) {
    return res.status(400).json({ error: 'name and phone required' });
  }
  const normalizedPhone = String(phone).replace(/[\s()-]+/g, '');
  if (!/^\+?\d{7,15}$/.test(normalizedPhone)) {
    return res.status(400).json({ error: 'invalid phone' });
  }
  const ordersPath = path.join(dir, 'orders.json');
  try {
    let orders = [];
    try {
      const raw = await readFile(ordersPath, 'utf8');
      orders = JSON.parse(raw);
      if (!Array.isArray(orders)) orders = [];
    } catch {
      orders = [];
    }
    const entry = {
      id: Date.now(),
      createdAt: new Date().toISOString(),
      name: String(name).trim().slice(0, 100),
      phone: String(phone).trim().slice(0, 40),
      apartmentId,
      floor,
      unitNumber,
      areaSqm,
      priceUsd,
    };
    orders.push(entry);
    await writeFile(ordersPath, JSON.stringify(orders, null, 2), 'utf8');
    res.status(201).json({ ok: true, order: entry });
  } catch (err) {
    console.error('orders.json:', err.message);
    res.status(500).json({ error: 'failed to save order' });
  }
});

// На Vercel приложение запускает сама платформа, локально — слушаем порт
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Планировщик: http://localhost:${PORT}`);
  });
}

export default app;
