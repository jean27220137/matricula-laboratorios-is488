-- Migration 0004: Fix password hashes with real PBKDF2-SHA256 values
-- Password for all users: "password123"
-- Generated with: Node.js crypto.pbkdf2(password, salt, 100000, 32, 'sha256').toString('base64')

UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_admin$uMZSPSmLCkk63X7U8xmmHxEWsSzeCXvNNckLPFpM7NM=' WHERE code = 'ADMIN001';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_1$1qf356ywEl/lCUbu1W6oOFBrSsa/RaiMW9hfQJSt8fw='  WHERE code = '20201001';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_2$thBl5Lw7//5aNll/0Kyrsv/8eWW6RJfFtBbvzONqq+o='  WHERE code = '20201002';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_3$cSOYebi8TRxwV34h1G77Fwid+MDNqVU14C1be3w3vBo='  WHERE code = '20201003';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_4$9ayNMrLUrl3YgGQ57sHxNnScByBIdIN8OJsHNL7hrYk='  WHERE code = '20201004';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_5$+QMJbrnebelaZ82QzY4u9gWxRH65A12PyRPCxH2hE+Y='  WHERE code = '20201005';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_6$iuENegmoeezWwC6W84i6QdQKdzNGlEYlUnuOB1Ya0vM='  WHERE code = '20201006';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_7$o5lPrkFR3irCwNrGW6fnHoP8pIHBYKt3jy5RezfkVh0='  WHERE code = '20201007';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_8$WDCzR3t08MhkE/Vf5IAmbLQ+QjkWsW8lKv4Td9Qd9tE='  WHERE code = '20201008';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_9$o8pj7k2LErpbtbr0SPQu9SpETqBd9QxtgeXMtti6tNg='  WHERE code = '20201009';
UPDATE students SET password_hash = 'pbkdf2$sha256$100000$dev_salt_10$dgcXatzc9j3pnJtsZ2718npvO8Nn33PuYYpirDdq4qo=' WHERE code = '20201010';
