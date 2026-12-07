<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('hotels')) {
            Schema::create('hotels', function (Blueprint $table) {
                $table->id();
                $table->string('name', 160);
                $table->string('category', 60)->default('Hotel');
                $table->string('city', 100)->default('');
                $table->double('lat');
                $table->double('lng');
                $table->integer('price_lkr')->default(0);
                $table->text('photo_url')->nullable();
                $table->text('description')->nullable();
                $table->timestamp('created_at')->useCurrent();
            });
        }

        if (!Schema::hasTable('tourist_spots')) {
            Schema::create('tourist_spots', function (Blueprint $table) {
                $table->id();
                $table->string('name', 160);
                $table->string('category', 60)->default('Attraction');
                $table->double('lat');
                $table->double('lng');
                $table->text('photo_url')->nullable();
                $table->text('description')->nullable();
                $table->timestamp('created_at')->useCurrent();
            });
        }
    }

    public function down(): void
    {
        // Keep existing travel data safe on rollback
    }
};
