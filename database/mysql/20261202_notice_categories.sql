-- Run once on an existing database. Existing notices remain unchanged and use 'khac'.
ALTER TABLE thong_bao ADD COLUMN loai ENUM('tuyen_sinh','dao_tao','khac') NOT NULL DEFAULT 'khac' AFTER noi_dung;
