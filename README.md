# MobSF Security Scanning Platform

## Introduction
The rapid proliferation of Android applications has made automated security testing a critical necessity. This project aims to build a highly scalable, robust, and aesthetically premium full-stack web application that allows security engineers and developers to seamlessly upload APK files, orchestrate automated deep static analysis using the Mobile Security Framework (MobSF), and view actionable results.

## Problem Statement
Running dynamic and static analysis on Android applications is typically a blocking, resource-intensive, and highly technical process. Developers often lack an intuitive, centralized dashboard to track historical scans, understand mapped OWASP vulnerabilities, and generate executive-ready PDF reports.

## Objectives
- **Frictionless Ingestion:** Provide a secure, monitored upload portal for APK files with strict magic-byte validation.
- **Asynchronous Execution:** Ensure the web interface remains responsive while offloading the heavy MobSF scanning process to background queues.
- **Actionable Insights:** Translate dense MobSF JSON payloads into an interactive React dashboard featuring AI-driven risk scoring, OWASP mapping, and interactive charts.
- **Enterprise Readiness:** Implement robust JWT authentication, comprehensive input validation, rate limiting, and structured Winston logging.

## System Architecture
This platform utilizes a decoupled, modern architecture:

1. **Frontend (React/Vite):** A dark-mode optimized, cybersecurity-themed dashboard styled with Tailwind CSS and shadcn/ui. (Deployed on Vercel)
2. **Backend Gateway (Node.js/Express):** A clean-architecture REST API managing file uploads, user authentication, and task orchestration. (Deployed on Render/Railway)
3. **Task Queue (BullMQ + Redis):** Handles the asynchronous communication with MobSF to prevent HTTP gateway timeouts during lengthy scans.
4. **Data Persistence (MongoDB Atlas):** Stores user profiles, scan metadata, and parsed vulnerability summaries.
5. **Security Engine (MobSF Docker):** A standalone AWS EC2 instance strictly dedicated to running the MobSF container.
6. **Object Storage (AWS S3 / MinIO):** Secure storage for raw APK files and overarching JSON/PDF report artifacts.

## Implementation Phases
*Refer to the `task.md` and `implementation_plan.md` artifacts for the granular checklist.*
1. Infrastructure & Monorepo Setup
2. MongoDB & JWT Authentication
3. Core Engineering & Upload Processing
4. MobSF Integration, PDF Generation, & AI Scoring
5. Frontend UI/UX (React)
6. Production Deployment
7. Comprehensive Security Hardening
8. Final Documentation

## Screenshots
*(Placeholders - to be updated upon UI completion)*
- `[Insert Image: Login Screen]`
- `[Insert Image: Secure Drag & Drop Upload Portal]`
- `[Insert Image: Vulnerability Dashboard with Charts]`
- `[Insert Image: Downloaded PDF Summary]`

## Future Scope
- **Dynamic Analysis Integration:** Expand the architecture to support Genymotion/Corellium for runtime behavioral analysis.
- **iOS (IPA) Support:** Extend the file validators and MobSF wrappers to process iOS binaries.
- **CI/CD Integration Pipeline:** Develop a CLI tool or GitHub Action to trigger scans directly from development branches.
- **Machine Learning Enhancements:** Train a custom model to identify false positives based on historical scan feedback from security engineers.

## Conclusion
By bridging a robust Node.js orchestration layer with a premium React frontend and the raw analytical power of MobSF, this project delivers a production-grade automated security testing platform. It significantly lowers the friction required to integrate continuous security validation into the mobile application development lifecycle.
