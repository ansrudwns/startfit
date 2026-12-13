# StartFit Django 백엔드

Django 5.2, Django REST Framework, SQLite를 사용합니다. 기본 API 접근 정책은 JWT 인증이며, 기업 데이터셋 목록과 상세 조회는 공개입니다.

## 로컬에서 시작하기

저장소 루트에서 PowerShell로 실행합니다. 팀 개발 환경 통일을 위해 **Python 3.11**을 사용하며, `backend/requirements.txt`에 공통 백엔드 패키지 버전을 고정해 두었습니다. 기존 환경변수 파일은 그대로 사용합니다.

```powershell
py -3.11 -m venv .venv
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe backend/manage.py migrate
.\.venv\Scripts\python.exe backend/manage.py check
.\.venv\Scripts\python.exe backend/manage.py test datasets
.\.venv\Scripts\python.exe backend/manage.py runserver
```

SQLite 기본 경로는 `backend/db.sqlite3`입니다. 별도 DB 파일을 쓸 때는 `DJANGO_SQLITE_PATH`를 설정합니다. 임베딩 파일은 기본적으로 `backend/.runtime/embeddings/`에 저장하며, `STARTFIT_EMBEDDINGS_DIR`로 변경할 수 있습니다.

## 기업 데이터 적재와 조회

```powershell
.\.venv\Scripts\python.exe backend/manage.py import_startups
```

인자 없이 실행하면 기본 경로(`data/processed/startups/`)에서 `startups.json`과 `company_embeddings.npz`를 읽습니다. 필요 시 `import_startups '<폴더 또는 ZIP 경로>'`처럼 경로를 직접 지정하거나 `STARTFIT_STARTUP_BUNDLE_PATH`로 기본 경로를 변경할 수 있습니다. 적재 전에 벡터 차원·값·기업 ID·행 번호를 대조합니다. 다시 적재하면 `source_name`과 `external_id`로 기존 기업을 찾아 원본 소개와 임베딩 연결을 갱신합니다. 적재 파일에서 근거가 채워진 4축 필드는 함께 갱신합니다. 근거가 비어 있는 경우 DB의 기존 4축 값을 보존하며, 별도로 기록한 운영 상태, 산업 분류와 한국어 요약도 보존합니다.

- 기업 목록은 `GET /api/v1/datasets/startups/`에서 조회합니다. `q`, `source`, `status`, `industry`, `page`, `page_size`를 지원합니다. 기본 페이지 크기는 12입니다.
- 기업 상세는 `GET /api/v1/datasets/startups/{company_id}/`에서 조회합니다. 연결된 공개 근거는 `signals`에 포함됩니다.
- 기업 벡터가 필요한 서비스 코드는 `datasets.embeddings.load_company_embedding`으로 해당 기업의 벡터를 읽을 수 있습니다.
