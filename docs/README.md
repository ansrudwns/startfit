# StartFit (스타트핏) 설계 문서 인덱스

- **서비스명**: StartFit (스타트핏) — `AI 기반 IT 스타트업 아이디어 분석 및 사업화 지원 통합 솔루션 서비스`
- **기준 문서**: `(26_1210) 관통템플릿_Python_16기_12회차.pdf`, 팀 기획서(`사용자 서비스 흐름 / 추천 및 분석 결과 구성`), `live-codes` 스타터 코드

---

## 1. 문서 목록 및 명세서 요구사항 매핑

| 순번 | 문서 파일 | 대응 요구사항 | 핵심 내용 |
| :---: | --- | --- | --- |
| 01 | [01_데이터_탐색_및_수집_계획서.md](./01_데이터_탐색_및_수집_계획서.md) | `F1204` | KDB 넥스트라운드 CSV(IT ~1,000건 선별)+`yc-oss`(IT 600건)+K-Startup v02(ICT 우선)+KIPRIS XML(IT IPC)+NAVER API HUB+OpenDART 검증, 4축 ETL+`.npz` 512d 임베딩 |
| 02 | [02_프로젝트_구조_설계서.md](./02_프로젝트_구조_설계서.md) | `F1203` | IT 스타트업 특화 시스템 아키텍처, `ThreadPoolExecutor` 병렬 API & 부분 Fallback, Django `startfit` 5개 앱, Vue 3 11개 라우터 및 `MarketTrendChart` |
| 03 | [03_ERD_설계서.md](./03_ERD_설계서.md) / [erd.dbml](./erd.dbml) | `F1205` | 16개 테이블(핵심 모델 14종+M:N 2종), IT 10대 산업 태그·4축 ETL 필드·`embedding_index`·`search_queries`·`trend_snapshot`·`external_api_status`, `dbdiagram.io` DBML |
| 04 | [04_API_명세서.md](./04_API_명세서.md) | `F1208` | RESTful 설계 원칙, 5개 도메인 36개 Endpoint 일람, IT SaaS 예시 및 `search_queries`·`trend_snapshot`·`external_api_status` 반영 JSON 명세 |
| 05 | [05_추천_기능_설계서.md](./05_추천_기능_설계서.md) | `F1209` | Track A(`.npz` 512d 코사인 + 4축 비교 + 생존 편향 방지 리랭킹) & Track B(ICT 공고/IT IPC 특허 우선 매칭 + Query Relaxation + 병렬 Fallback) |
| 06 | [06_보안_설계서.md](./06_보안_설계서.md) | `NF1202` | 루트 `.env`/`python-dotenv` 및 Vite `VITE_API_BASE_URL` 분리, NAVER API HUB 헤더·Decoding 키·KDB `대표자명` 제외, JWT 회전, 소유자 전용(`IsIdeaOwner`) 보호, Throttle & 프롬프트 인젝션 방어 |
| 07 | [07_AI_기능_설계서.md](./07_AI_기능_설계서.md) | `F1211` | GMS 모델 라우팅(`gpt-4o-mini`/`gpt-4o`/`text-embedding-3-small 512d`), IT 10대 태그 & `is_it_startup` ETL 필터, 크레딧 절감 5원칙, `AI-01`~`AI-05` 프롬프트 |

---

## 2. `(템플릿)지역n반_n조_프로젝트명.docx` 제출 양식 반영 가이드

| 제출 양식 장(Section) | 참조할 설계서 | 반영 방법 |
| --- | --- | --- |
| **1. 프로젝트 개요** | `02_프로젝트_구조_설계서.md`, `07_AI_기능_설계서.md` | 서비스명(`StartFit / 스타트핏`), 주요 기능, 11개 페이지 구성 및 AI 기능 요약 반영 |
| **3. 데이터 탐색** | `01_데이터_탐색_및_수집_계획서.md` | 2.1절 데이터 소스별 상세 조사표 및 IT 특화 목표 확보량(1,750건+) 표 붙여넣기 |
| **4. 프로젝트 구조** | `02_프로젝트_구조_설계서.md`, `03_ERD_설계서.md`, `erd.dbml` | 시스템 아키텍처, 앱/컴포넌트 구조, [erd.dbml](./erd.dbml)을 `dbdiagram.io`에 붙여넣어 이미지 캡처 첨부 |
| **5. 화면 설계** | `02_프로젝트_구조_설계서.md` | 5장 Vue Router 11개 페이지 목록표 및 주요 기능 요약 반영 (Figma 와이어프레임 보완) |
| **6. API 명세** | `04_API_명세서.md`, `06_보안_설계서.md` | 3장 Endpoint별 상세 표 및 6장 보안/인증/API Key 관리 방안 반영 |
