CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX "Ad_courseTitle_trgm_idx"
  ON "Ad" USING GIN ("courseTitle" gin_trgm_ops);

CREATE INDEX "Ad_normalizedCourseTitle_trgm_idx"
  ON "Ad" USING GIN ("normalizedCourseTitle" gin_trgm_ops);

CREATE INDEX "Ad_topics_trgm_idx"
  ON "Ad" USING GIN ("topics" gin_trgm_ops);

CREATE INDEX "Course_title_trgm_idx"
  ON "Course" USING GIN ("title" gin_trgm_ops);

CREATE INDEX "UniversityAlias_normalizedName_trgm_idx"
  ON "UniversityAlias" USING GIN ("normalizedName" gin_trgm_ops);
