/**
 * Initial seed data for StockFlow.
 * Provides realistic products, orders, stock movement logs, and activity entries.
 */

import { DEFAULT_LOW_STOCK_THRESHOLD, ORDER_STATUSES } from '../js/utils/constants.js';

export function createSeedState() {
  return {
    products: [
      {
        id: 'prod-101',
        name: 'Mechanical Wireless Keyboard',
        sku: 'KB-WL-101',
        category: 'Audio & Peripherals',
        price: 79.99,
        stock: 24,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
        createdAt: '2026-11-10T09:15:00.000Z'
      },
      {
        id: 'prod-102',
        name: 'USB-C 7-in-1 Hub Adapter',
        sku: 'HB-UC-102',
        category: 'Storage & Cables',
        price: 44.5,
        stock: 4,
        lowStockThreshold: 6,
        createdAt: '2026-11-11T10:30:00.000Z'
      },
      {
        id: 'prod-103',
        name: '27-inch IPS Monitor Arm',
        sku: 'MA-IP-103',
        category: 'Home & Office',
        price: 119.0,
        stock: 0,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
        createdAt: '2026-11-12T11:45:00.000Z'
      },
      {
        id: 'prod-104',
        name: 'Noise-Cancelling Studio Headset',
        sku: 'HD-NC-104',
        category: 'Audio & Peripherals',
        price: 149.99,
        stock: 15,
        lowStockThreshold: 5,
        createdAt: '2026-11-13T14:20:00.000Z'
      },
      {
        id: 'prod-105',
        name: '1TB Portable NVMe SSD',
        sku: 'SD-NV-105',
        category: 'Storage & Cables',
        price: 94.0,
        stock: 3,
        lowStockThreshold: 5,
        createdAt: '2026-11-14T16:05:00.000Z'
      },
      {
        id: 'prod-106',
        name: 'Ergonomic Vertical Mouse',
        sku: 'MS-ER-106',
        category: 'Accessories',
        price: 39.99,
        stock: 32,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
        createdAt: '2026-11-15T08:50:00.000Z'
      },
      {
        id: 'prod-107',
        name: 'Smart Desk LED Lamp',
        sku: 'LP-SD-107',
        category: 'Home & Office',
        price: 54.0,
        stock: 12,
        lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
        createdAt: '2026-11-16T13:10:00.000Z'
      }
    ],
    orders: [
      {
        id: 'ord-2001',
        customerName: 'Nadia Rahman',
        customerEmail: 'nadia.rahman@example.com',
        items: [
          {
            productId: 'prod-101',
            name: 'Mechanical Wireless Keyboard',
            sku: 'KB-WL-101',
            unitPrice: 79.99,
            quantity: 1
          },
          {
            productId: 'prod-106',
            name: 'Ergonomic Vertical Mouse',
            sku: 'MS-ER-106',
            unitPrice: 39.99,
            quantity: 1
          }
        ],
        totalAmount: 119.98,
        status: ORDER_STATUSES.COMPLETED,
        stockDeducted: true,
        stockRestored: false,
        createdAt: '2026-11-18T10:00:00.000Z'
      },
      {
        id: 'ord-2002',
        customerName: 'Tariq Mahmud',
        customerEmail: 'tariq.mahmud@example.com',
        items: [
          {
            productId: 'prod-104',
            name: 'Noise-Cancelling Studio Headset',
            sku: 'HD-NC-104',
            unitPrice: 149.99,
            quantity: 1
          }
        ],
        totalAmount: 149.99,
        status: ORDER_STATUSES.PROCESSING,
        stockDeducted: true,
        stockRestored: false,
        createdAt: '2026-11-19T12:30:00.000Z'
      },
      {
        id: 'ord-2003',
        customerName: 'Farhana Karim',
        customerEmail: 'farhana.karim@example.com',
        items: [
          {
            productId: 'prod-107',
            name: 'Smart Desk LED Lamp',
            sku: 'LP-SD-107',
            unitPrice: 54.0,
            quantity: 2
          }
        ],
        totalAmount: 108.0,
        status: ORDER_STATUSES.PENDING,
        stockDeducted: true,
        stockRestored: false,
        createdAt: '2026-11-20T15:15:00.000Z'
      },
      {
        id: 'ord-2004',
        customerName: 'Sajid Hasan',
        customerEmail: 'sajid.hasan@example.com',
        items: [
          {
            productId: 'prod-102',
            name: 'USB-C 7-in-1 Hub Adapter',
            sku: 'HB-UC-102',
            unitPrice: 44.5,
            quantity: 1
          }
        ],
        totalAmount: 44.5,
        status: ORDER_STATUSES.CANCELLED,
        stockDeducted: false,
        stockRestored: true,
        createdAt: '2026-11-21T09:40:00.000Z'
      }
    ],
    stockHistory: [
      {
        id: 'stk-301',
        productId: 'prod-102',
        productName: 'USB-C 7-in-1 Hub Adapter',
        type: 'decrease',
        quantityChange: -2,
        previousStock: 6,
        newStock: 4,
        reason: 'Damaged unit removed during warehouse check',
        timestamp: '2026-11-17T11:20:00.000Z'
      },
      {
        id: 'stk-302',
        productId: 'prod-103',
        productName: '27-inch IPS Monitor Arm',
        type: 'decrease',
        quantityChange: -5,
        previousStock: 5,
        newStock: 0,
        reason: 'Batch depleted; awaiting restock shipment',
        timestamp: '2026-11-17T16:45:00.000Z'
      },
      {
        id: 'stk-303',
        productId: 'prod-105',
        productName: '1TB Portable NVMe SSD',
        type: 'increase',
        quantityChange: 3,
        previousStock: 0,
        newStock: 3,
        reason: 'Partial supplier restock received',
        timestamp: '2026-11-18T08:30:00.000Z'
      }
    ],
    activities: [
      {
        id: 'act-401',
        action: 'PRODUCT_SEEDED',
        description: 'Initialized catalog with 7 e-commerce products.',
        timestamp: '2026-11-16T13:10:00.000Z'
      },
      {
        id: 'act-402',
        action: 'STOCK_ADJUSTED',
        description: 'Adjusted stock for 1TB Portable NVMe SSD from 0 to 3.',
        timestamp: '2026-11-18T08:30:00.000Z'
      },
      {
        id: 'act-403',
        action: 'ORDER_CREATED',
        description: 'Created order ord-2003 for Farhana Karim ($108.00).',
        timestamp: '2026-11-20T15:15:00.000Z'
      }
    ]
  };
}