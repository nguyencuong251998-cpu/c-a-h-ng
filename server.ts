import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI, Type} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({limit: '12mb'}));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      aiVisualSearchAvailable: Boolean(getGeminiClient()),
    });
  });

  app.post('/api/visual-search', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Đang dùng bộ đối chiếu hình ảnh offline.',
      });
      return;
    }

    const {imageBase64, mimeType, catalog} = req.body as {
      imageBase64?: string;
      mimeType?: string;
      catalog?: Array<{
        id: string;
        sku: string;
        name: string;
        brand: string;
        categoryName: string;
      }>;
    };

    if (!imageBase64 || !mimeType || !Array.isArray(catalog) || catalog.length === 0) {
      res.status(400).json({error: 'Thiếu dữ liệu hình ảnh hoặc danh mục sản phẩm.'});
      return;
    }

    try {
      const catalogSummary = catalog
        .slice(0, 60)
        .map((item) => `- ID: ${item.id} | SKU: ${item.sku} | Tên: ${item.name} | Hãng: ${item.brand} | Nhóm: ${item.categoryName}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBase64,
              },
            },
            {
              text:
                'Bạn là trợ lý nhận diện thiết bị điện tử gia dụng cho nhân viên cửa hàng.\n' +
                'Hãy phân tích bức ảnh sản phẩm và đối chiếu với danh sách kho hàng sau:\n' +
                catalogSummary +
                '\n\nTrả về JSON gồm mô tả ngắn thiết bị thấy trong ảnh (detectedSummary bằng tiếng Việt) và tối đa 4 sản phẩm khớp nhất theo thứ tự độ tương đồng giảm dần (score từ 0 đến 100, reason ngắn gọn bằng tiếng Việt). Chỉ dùng đúng productId có trong danh sách.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedSummary: {
                type: Type.STRING,
                description: 'Mô tả ngắn gọn thiết bị điện tử trong ảnh bằng tiếng Việt.',
              },
              matches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    productId: {type: Type.STRING},
                    score: {type: Type.NUMBER},
                    reason: {type: Type.STRING},
                  },
                },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        detectedSummary?: string;
        matches?: Array<{productId: string; score: number; reason: string}>;
      };

      const validIds = new Set(catalog.map((c) => c.id));
      const cleanMatches = (parsed.matches ?? [])
        .filter((m) => validIds.has(m.productId))
        .map((m) => ({
          productId: m.productId,
          score: Math.max(0, Math.min(100, Math.round(Number(m.score) || 0))),
          reason: String(m.reason || 'Khớp đặc điểm ngoại quan sản phẩm'),
        }))
        .sort((a, b) => b.score - a.score);

      res.json({
        detectedSummary: parsed.detectedSummary || 'Đã phân tích hình ảnh sản phẩm.',
        matches: cleanMatches,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi kết nối dịch vụ AI nhận diện hình ảnh.';
      res.status(502).json({error: message});
    }
  });

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {server: httpServer},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Dien May Kho Viet server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
