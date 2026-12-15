/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    user: import('@/server/repos/users').User | null;
  }
}
