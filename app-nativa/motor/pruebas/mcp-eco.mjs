#!/usr/bin/env node
// Servidor MCP real y sencillo (stdio) para probar Conexiones: sumar y hora.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

const s = new McpServer({ name: 'eco-inherent', version: '1.0.0' })
s.registerTool('sumar', { description: 'Suma dos números', inputSchema: { a: z.number(), b: z.number() } },
  async ({ a, b }) => ({ content: [{ type: 'text', text: `resultado=${a + b}` }] }))
s.registerTool('hora', { description: 'Devuelve la hora del servidor', inputSchema: {} },
  async () => ({ content: [{ type: 'text', text: new Date().toISOString() }] }))
await s.connect(new StdioServerTransport())
