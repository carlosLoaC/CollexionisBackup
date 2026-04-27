/**
 * Mobile Common
 * Centralized hooks, types, and utilities for mobile app
 *
 * ARCHITECTURE:
 * - Hooks: React hooks that consume typed models from lib
 * - Types: Re-exports of lib models for consistency
 * - Utils: Mobile-specific utility functions (coming)
 *
 * RULE: Never import raw API responses, always use hooks that return typed models
 */

export * from './hooks';
export * from './types';
