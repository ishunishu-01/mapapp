<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'role')) {
                $table->string('role', 30)->default('user')->after('password');
            }
            if (!Schema::hasColumn('users', 'phone')) {
                $table->string('phone', 30)->nullable()->after('role');
            }
            if (!Schema::hasColumn('users', 'is_active')) {
                $table->boolean('is_active')->default(true)->after('is_admin');
            }
        });

        // Preserve existing admins
        DB::table('users')->where('is_admin', true)->update(['role' => 'admin']);

        Schema::table('hotels', function (Blueprint $table) {
            if (!Schema::hasColumn('hotels', 'owner_id')) {
                $table->foreignId('owner_id')
                    ->nullable()
                    ->unique()
                    ->after('id')
                    ->constrained('users')
                    ->nullOnDelete();
            }
            if (!Schema::hasColumn('hotels', 'amenities')) {
                $table->text('amenities')->nullable()->after('description');
            }
        });

        if (!Schema::hasTable('hotel_packages')) {
            Schema::create('hotel_packages', function (Blueprint $table) {
                $table->id();
                if (DB::getDriverName() === 'mysql') {
                    $idCol = DB::selectOne("SHOW COLUMNS FROM `hotels` WHERE Field = 'id'");
                    $type = strtolower((string) ($idCol->Type ?? 'bigint unsigned'));
                    if (str_contains($type, 'bigint') && str_contains($type, 'unsigned')) {
                        $table->foreignId('hotel_id')->constrained('hotels')->cascadeOnDelete();
                    } elseif (str_contains($type, 'unsigned')) {
                        $table->unsignedInteger('hotel_id');
                        $table->foreign('hotel_id')->references('id')->on('hotels')->cascadeOnDelete();
                    } else {
                        $table->integer('hotel_id');
                        $table->foreign('hotel_id')->references('id')->on('hotels')->cascadeOnDelete();
                    }
                } else {
                    $table->foreignId('hotel_id')->constrained('hotels')->cascadeOnDelete();
                }
                $table->string('title', 160);
                $table->integer('price_lkr')->default(0);
                $table->string('duration', 80)->default('');
                $table->text('included_things')->nullable();
                $table->text('photo_url')->nullable();
                $table->text('description')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamp('created_at')->useCurrent();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('hotel_packages');

        Schema::table('hotels', function (Blueprint $table) {
            if (Schema::hasColumn('hotels', 'owner_id')) {
                $table->dropForeign(['owner_id']);
                $table->dropUnique(['owner_id']);
                $table->dropColumn('owner_id');
            }
            if (Schema::hasColumn('hotels', 'amenities')) {
                $table->dropColumn('amenities');
            }
        });

        Schema::table('users', function (Blueprint $table) {
            foreach (['is_active', 'phone', 'role'] as $col) {
                if (Schema::hasColumn('users', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
