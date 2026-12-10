<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('hotel_posts')) {
            Schema::create('hotel_posts', function (Blueprint $table) {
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
                $table->string('title', 160)->default('');
                $table->text('image_url');
                $table->text('caption')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamp('created_at')->useCurrent();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('hotel_posts');
    }
};
