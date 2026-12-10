<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HotelPackage extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'hotel_id',
        'title',
        'price_lkr',
        'duration',
        'included_things',
        'photo_url',
        'description',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'hotel_id' => 'integer',
            'price_lkr' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function hotel(): BelongsTo
    {
        return $this->belongsTo(Hotel::class, 'hotel_id');
    }
}
