<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HotelPost extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'hotel_id',
        'title',
        'image_url',
        'caption',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'hotel_id' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function hotel(): BelongsTo
    {
        return $this->belongsTo(Hotel::class, 'hotel_id');
    }
}
