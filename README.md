# Job Tracker

A multi-tenant job tracker for small building firms: customers, sites, jobs, notes and photos, with roles per firm.

## Stack

- pnpm monorepo: Fastify API (`apps/api`), React and Vite web app (`apps/web`), shared Zod schemas (`packages/shared`)
- PostgreSQL with Drizzle migrations; S3-compatible object storage (MinIO locally)
- Docker and Docker Compose; GitHub Actions CI publishing images to GHCR
- Kubernetes (K3s) with Kustomize overlays; Ansible for provisioning and deploys

## About this repository

This repository was rebuilt on 4 December 2026 so that each DevOps stage arrives as its own pull request. The original history is kept in the archived `job-tracker-archive` repository.
